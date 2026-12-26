/**
 * What the page remembers by itself, all of it listed here. Each has a place, such as a tab, and belongs to one project.
 * A window of glop and a browser each remember their own.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { find } from '#calls/find.ts';
import { recordId } from '#calls/shapes/ids.ts';
import { useProject } from './project.ts';

const { filters, folds, group, sort, under } = find.takes.shape;
const key = under.unwrap();

/** One thing to remember. What no longer has its form is as if it was never there. */
interface Memory<T> {
  recall: (project: string, place: string) => T | undefined;
  remember: (project: string, place: string, value: T) => void;
  forget: (project: string, place: string) => void;
  /** Forgets it for this place and everything inside it. */
  leave: (project: string, place: string) => void;
}

const changes = new EventTarget();
const listen = (changed: () => void) => {
  changes.addEventListener('change', changed);
  return () => changes.removeEventListener('change', changed);
};

function keep<T>(box: () => Storage, kind: string, shape: z.ZodType<T>): Memory<T> {
  const held = new Map<string, T | undefined>(); // so it is the same one each time, and there also when nothing can be saved
  const named = (project: string, place: string) => `glop:${project}:${kind}:${place}`;
  addEventListener('storage', ({ key: name }) => {
    if (name === null) held.clear();
    else if (!held.delete(name)) return;
    changes.dispatchEvent(new Event('change')); // another window has changed it
  });
  const change = (name: string, value: T | undefined, save: (saved: Storage, name: string) => void) => {
    held.set(name, value);
    try {
      save(box(), name);
    } catch {
      // The browser saves nothing, so it lasts as long as the page is open
    }
    changes.dispatchEvent(new Event('change'));
  };
  return {
    recall: (project, place) => {
      const name = named(project, place);
      if (!held.has(name)) held.set(name, read(box, name, shape));
      return held.get(name);
    },
    remember: (project, place, value) =>
      change(named(project, place), value, (saved, name) => saved.setItem(name, JSON.stringify(value))),
    forget: (project, place) => change(named(project, place), undefined, remove),
    leave: (project, place) => {
      const all = named(project, place);
      const known = new Set([...held.keys(), ...namesIn(box)]);
      for (const name of known) if (name === all || name.startsWith(`${all}/`)) change(name, undefined, remove);
    },
  };
}

const remove = (saved: Storage, name: string) => saved.removeItem(name);

function namesIn(box: () => Storage) {
  try {
    return Object.keys(box());
  } catch {
    return []; // nothing was ever saved
  }
}

function read<T>(box: () => Storage, name: string, shape: z.ZodType<T>) {
  let saved: unknown;
  try {
    saved = JSON.parse(box().getItem(name) ?? 'null');
  } catch {
    // Nothing can be read, so nothing was there
  }
  return shape.safeParse(saved).data;
}

/** Until this window is closed, also when the page is loaded again. */
const visit = <T>(kind: string, shape: z.ZodType<T>) => keep(() => sessionStorage, kind, shape);
/** For good, in all windows of this browser. */
const good = <T>(kind: string, shape: z.ZodType<T>) => keep(() => localStorage, kind, shape);

export const memory = {
  /** The address the project was left at. */
  home: visit('home', z.string()),
  /** Of a list. */
  search: visit('search', z.string()),
  /** Those chosen instead of the ones the tab starts with. */
  filters: visit('filters', filters.unwrap()),
  folds: visit('folds', folds.unwrap()),
  /** How far something is scrolled. */
  scroll: visit('scroll', z.object({ left: z.number(), top: z.number() })),
  /** The row at the top of a list, and how much of it is above the edge. A heading has no line. */
  row: visit('row', z.object({ under: key, line: z.object({ key, at: z.number() }).optional(), above: z.number() })),
  /** The open record that a list was scrolled to last, so it goes to each only once. */
  shown: visit('shown', recordId),
  /** Which side bar of a file is open. */
  side: visit('side', z.string()),
  /** How much room it has there, beside the file or below it. */
  sideRoom: visit('side-room', z.object({ width: z.number().optional(), height: z.number().optional() })),
  /** What someone looks at in a file. Each type of file has its own, and only that knows its form. */
  camera: visit('camera', z.unknown()),
  /** The record whose file one is compared with. */
  against: visit('against', z.string()),
  /** How the two are compared, and how far across the change from one to the other is. */
  comparison: visit('comparison', z.object({ way: z.string().optional(), cut: z.number().min(0).max(100).optional() })),
  /** Which file of a step somebody looks at, where one is being made and one was handed in. */
  moment: visit('moment', z.enum(['working', 'handed-in'])),
  /** The chosen comment on a file. */
  chosen: visit('chosen', z.string()),

  /** Of a tab, or of a section wherever it is. */
  view: good('view', z.string()),
  group: good('group', group.unwrap()),
  order: good('order', z.object({ by: sort.unwrap(), down: z.boolean() })),
  listWidth: good('list-width', z.number()),
  /** How files of a type are drawn, one choice for all of them. Only that type knows the form of its own. */
  display: good('display', z.record(z.string(), z.unknown())),
  /** Whether files of a type repeat. */
  repeat: good('repeat', z.record(z.string(), z.boolean())),
};

export type Held<Kind> = Kind extends Memory<infer T> ? T : never;

/** What is remembered at this place, and how to change it. Changed to nothing, it is forgotten. */
export function useMemory<T>(one: Memory<T>, place = '') {
  const { id } = useProject();
  const value = useSyncExternalStore(listen, () => one.recall(id, place));
  const change = useCallback(
    (to?: T) => (to === undefined ? one.forget(id, place) : one.remember(id, place, to)),
    [one, id, place],
  );
  return [value, change] as const;
}

/**
 * For what is only remembered when it is left, such as how far something is scrolled. The first is done now, and the
 * second when this part of the page is hidden or closed, or the whole page is. An effect gives this back.
 */
export function untilLeft(come: () => void, leave: () => void) {
  come();
  addEventListener('pagehide', leave);
  return () => {
    removeEventListener('pagehide', leave);
    leave();
  };
}
