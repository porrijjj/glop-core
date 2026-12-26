/** Reads what the saved files of a project say. */
import { tooEarly } from './clock.ts';
import { assetEvent, taskEvent, type AssetEvent, type TaskEvent } from './events.ts';
import * as formats from './formats.ts';
import { idIn } from './ids.ts';
import type { Format } from './json.ts';
import { type Files, type Found, type FoundAsset, textsIn } from './look.ts';
import { word } from './pieces.ts';
import * as places from './places.ts';
import { saidNow } from './said.ts';
import { notOpen, type Problem, Problems } from './problems.ts';

/** An event with its ID and the moment it happened. The name of its file says both, unless the event itself knows better when. */
export type Happened<Event> = Event & { readonly id: string; readonly at: Date };
/** `order` is the moment in its name. Only that puts it in order, since the clock could have been wrong before it. */
export type Placed<Event> = Happened<Event> & { readonly order: Date };

/** A task or an asset with everything that happened to it, oldest first. */
interface Saved<Kind extends places.Kind, Text, Event> {
  readonly kind: Kind;
  readonly id: string;
  /** Its folder. */
  readonly place: string;
  readonly text: Text;
  readonly events: readonly Placed<Event>[];
}

/** Whether somebody deleted it. Then it counts as gone everywhere, and only its files stay. */
export const isDeleted = ({ events }: SavedTask | SavedAsset): boolean => events.some(({ what }) => what === 'deleted');

export type SavedTask = Saved<'tasks', formats.Task, TaskEvent>;
export interface SavedAsset extends Saved<'assets', formats.Asset, AssetEvent> {
  readonly parts: ReadonlyMap<string, formats.Part>;
  readonly folder: string | undefined;
}

/** What is read, with what is wrong in its files. The value is missing when nothing can be said without the wrong one. */
export interface Read<Of> {
  readonly value: Of;
  readonly problems: readonly Problem[];
}

/** What all records of a project share. */
export interface Shared {
  readonly project: formats.Project | undefined;
  readonly statuses: formats.Statuses | undefined;
  readonly properties: formats.Properties | undefined;
  readonly pages: formats.Pages | undefined;
  /** Also those that somebody deleted, since what they did still names them. */
  readonly users: ReadonlyMap<string, formats.User>;
  readonly tags: ReadonlyMap<string, formats.TagGroup>;
}

const inFolder = (all: Iterable<string>, folder: string) => [...all].filter((place) => place.startsWith(`${folder}/`));

class Reader {
  readonly problems = new Problems();
  readonly #files: Files;

  constructor(files: Files) {
    this.#files = files;
  }

  one<Of>(format: Format<Of>, place: string): Of | undefined {
    return this.problems.read(format, this.#files, place);
  }

  /** Every file by the ID that `named` finds in its place. */
  many<Of>(
    format: Format<Of>,
    all: readonly string[],
    named: (place: string) => string | undefined,
  ): [string, string, Of][] {
    const found = new Map<string, string[]>();
    for (const place of all) {
      const id = named(place);
      if (id === undefined) this.problems.lose(place, 'unexpected file name in glop folder; move it elsewhere');
      else found.set(id, [...(found.get(id) ?? []), place]);
    }
    return Array.from(this.problems.apart(found)).flatMap(([id, place]) => {
      const value = this.one(format, place);
      return value === undefined ? [] : [[id, place, value]];
    });
  }

  /** Without those that somebody deleted. */
  there<Of extends { readonly deleted: boolean }>(
    format: Format<Of>,
    all: readonly string[],
    named: (place: string) => string | undefined,
  ): Map<string, Of> {
    return new Map(this.many(format, all, named).flatMap(([id, , one]) => (one.deleted ? [] : [[id, one]])));
  }

  /** In the order of their names, which is the one that counts. */
  events<Event extends { readonly what: string; readonly happened_at?: string }>(
    format: Format<Event>,
    { place, files }: Found,
  ): Placed<Event>[] {
    const all = this.many(
      format,
      inFolder(files, places.eventsOf(place)),
      (file) => places.eventNamed(file)?.id,
    ).flatMap(([id, file, event]) => {
      const order = places.eventNamed(file)?.at;
      if (!order) return [];
      const why = tooEarly(order);
      if (why !== undefined) this.problems.add(file, why);
      const at = event.happened_at === undefined ? order : new Date(event.happened_at);
      return [Object.assign({ id, at, order }, event)];
    });
    if (!all.some((event) => event.what === 'created') && this.#shutIn(places.eventsOf(place)).length === 0)
      this.problems.add(place, 'creation event is missing; restore it from Git or delete the folder');
    return all;
  }

  #shutIn = (folder: string) => [...this.#files.shut].filter(([place]) => places.isIn(place, folder));

  /** Says what of a record nobody can look into. What was known of it still counts, and without that nobody knows all of it. */
  shut({ place: record, files }: Found): void {
    const said = new Set(this.problems.all.map(({ place }) => place));
    for (const [place, code] of this.#shutIn(record).filter(([one]) => !said.has(one)))
      if (files.some((file) => places.isIn(file, place))) this.problems.add(place, notOpen(code));
      else this.problems.lose(place, notOpen(code));
  }

  read<Of>(value: Of): Read<Of> {
    return { value, problems: this.problems.all };
  }
}

/** The name of a file without its ending. */
const nameOf = (place: string) => /([^/]+)\.json$/u.exec(place)?.[1];
/** The ID that a file is called after, unless nothing can have that. */
const wordOf = (place: string) => word.safeParse(nameOf(place)).data;
/** The properties that a project adds to records, without looking at anything else in it. */
export const propertiesIn = (root: string): formats.Properties['properties'] =>
  new Problems().read(formats.properties, textsIn(root), places.PROPERTIES)?.properties ?? [];

/** The ID of the user whose file this is. */
export const userOf = (place: string): string | undefined =>
  place.startsWith(`${places.TEAM}/`) ? idIn(nameOf(place) ?? '') : undefined;

export function readShared(files: Files): Read<Shared> {
  const reader = new Reader(files);
  const all = [...files.places.keys()];
  return reader.read({
    project: reader.one(formats.project, places.PROJECT),
    statuses: reader.one(formats.statuses, places.STATUSES),
    properties: reader.one(formats.properties, places.PROPERTIES),
    pages: reader.one(formats.pages, places.PAGES),
    users: new Map(reader.many(formats.user, inFolder(all, places.TEAM), userOf).map(([id, , one]) => [id, one])),
    tags: reader.there(formats.tagGroup, inFolder(all, places.TAGS), wordOf),
  });
}

export function readTask(files: Files, found: Found): Read<SavedTask | undefined> {
  const reader = new Reader(files);
  const text = reader.one(formats.task, places.textOf('tasks', found.place));
  const events = saidNow(reader.events(taskEvent, found));
  reader.shut(found);
  return reader.read(text && { kind: 'tasks', id: found.id, place: found.place, text, events });
}

export function readAsset(files: Files, found: FoundAsset): Read<SavedAsset | undefined> {
  const { id, place, folder } = found;
  const reader = new Reader(files);
  const text = reader.one(formats.asset, places.textOf('assets', place));
  const events = saidNow(reader.events(assetEvent, found));
  const parts = reader.there(formats.part, inFolder(found.files, places.partsOf(place)), wordOf);
  reader.shut(found);
  return reader.read(text && { kind: 'assets', id, place, text, parts, events, folder });
}
