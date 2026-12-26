/** What the user of this computer writes and hasn't sent. It is in no project, where it would end up in Git. */
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { ListAtHome } from './list-at-home.ts';
import { idFor } from './ids.ts';
import { Unreadable } from './json.ts';
import { anything, id, moment, text } from './pieces.ts';
import { MADE } from './places.ts';
import { NotSaved } from './write.ts';

/** Which window wrote it, and how often that one had written before. */
const turn = z.strictObject({ window: text, turn: z.number() });
type Turn = Readonly<z.infer<typeof turn>>;

const draft = z.strictObject({ id, text, spot: anything.exactOptional() });
export type Draft = Readonly<z.infer<typeof draft>>;

/** Whose it is, and where they write it. `project` is the ID it has on this computer. */
const place = z.strictObject({ project: z.string(), user: id, place: text });
type Place = Readonly<z.infer<typeof place>>;

const one = place.extend({ draft, from: turn, at: moment });
type One = Readonly<z.infer<typeof one>>;
const NAME = 'drafts.json';
const drafts = new ListAtHome(NAME, 'drafts', 1, one);

export const draftsChanged = drafts.changed;

/** Why nobody can read or write them, in words for whoever writes. None when what was thrown says it. */
function whyNot(home: string, error: unknown): string | undefined {
  const file = join(home, MADE, NAME);
  const cause = error instanceof Unreadable ? error.cause : error; // what was wrong when the file was read
  if (cause instanceof Unreadable) {
    if (cause.format === 'none') return undefined;
    return cause.format === 'other'
      ? `The drafts file ${cause.message}`
      : `The drafts file at ${file} is corrupted; move or rename it to keep a copy so glop can create a new one`;
  }
  const code = cause instanceof Error && 'syscall' in cause && 'code' in cause ? cause.code : undefined;
  if (code === 'ENOSPC') return 'There is not enough disk space to save drafts';
  if (code === 'EPERM' || code === 'EACCES' || code === 'EBUSY')
    return `Cannot write to the drafts file at ${file}; it may be protected or open in another program`;
  return undefined;
}

function inWords<Of>(home: string, does: () => Of): Of {
  try {
    return does();
  } catch (error) {
    const why = whyNot(home, error);
    throw why === undefined ? error : new NotSaved(why, { cause: error });
  }
}

/** Whether something was saved under this ID for the record that `place` is about. */
export type IsSaved = (place: string, id: string) => boolean;

/**
 * The ID under which these words of a draft are saved, whichever window sends them and however often, whether they are a
 * comment, a reply or an edit. `resolved` is what they make of the comment they answer.
 */
export const sentAs = ({ id: own, text: words }: Pick<Draft, 'id' | 'text'>, resolved?: boolean): string =>
  idFor(own, words.trim(), String(resolved));
const wasSent = (at: string, own: Draft, isSaved: IsSaved) =>
  [undefined, true, false].some((resolved) => isSaved(at, sentAs(own, resolved)));

/** Nobody comes back to one after 90 days, and its record or its project can be gone. */
const LONGEST = 90 * 86_400_000;
/** Those that were not sent. */
const left = (all: readonly One[], project: string, isSaved: IsSaved) =>
  all.filter(
    (own) =>
      Date.now() - Date.parse(own.at) < LONGEST && !(own.project === project && wasSent(own.place, own.draft, isSaved)),
  );

/** What is at each place, and which window wrote it. It is more than one while no window knew of all of them. */
type Kept = Draft & { readonly from: Turn };
const keptIn = (all: readonly One[]): Kept[] => all.map((own) => ({ ...own.draft, from: own.from }));

export const draftsOn = (
  home: string,
  { project, user }: Omit<Place, 'place'>,
  isSaved: IsSaved,
): Record<string, Kept[]> => {
  const known = inWords(home, () => drafts.read(home));
  const all = left(known, project, isSaved).filter((own) => own.project === project && own.user === user);
  return Object.fromEntries([...Map.groupBy(all, (own) => own.place)].map(([at, own]) => [at, keptIn(own)]));
};

interface Write {
  readonly draft: Draft | null;
  readonly from: Turn;
  /** Those that this window knew. */
  readonly was: readonly Turn[];
}
const isKnownTo = ({ from, was }: Write, own: One) =>
  own.from.window === from.window || was.some((known) => isDeepStrictEqual(known, own.from));

/**
 * Puts one in the place of those its window knew, and gives all that are there now. What another window wrote meanwhile stays
 * beside it, so it is still the same draft when it turns out to be sent. One that was sent is nothing to keep.
 */
export function keepDraft(home: string, its: Place, written: Write, isSaved: IsSaved): Kept[] {
  const { draft: now, from } = written;
  const mine =
    now && !wasSent(its.place, now, isSaved) ? { ...its, draft: now, from, at: new Date().toISOString() } : undefined;
  let here: readonly One[] = [];
  const next = (before: readonly One[]) => {
    const all = left(before, its.project, isSaved);
    here = all.filter((own) => own.project === its.project && own.user === its.user && own.place === its.place);
    const others = all.filter((own) => !here.includes(own));
    if (here.some((own) => own.from.window === from.window && own.from.turn >= from.turn)) return all; // it came too late
    const isSame = (own: One) => own.from.window !== from.window && isDeepStrictEqual(own.draft, mine?.draft);
    here = here.filter((own) => isSame(own) || !isKnownTo(written, own));
    if (mine && !here.some(isSame)) here = [...here, mine];
    return [...others, ...here];
  };
  inWords(home, () => drafts.change(home, next));
  return keptIn(here);
}
