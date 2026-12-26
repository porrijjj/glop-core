/** What the user of this computer writes and hasn't sent. It is in no project, where it would end up in Git. */
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { AtHome } from './at-home.ts';
import { idFor } from './ids.ts';
import { anything, id, moment, text } from './pieces.ts';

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
const drafts = new AtHome('drafts.json', z.array(one));

/** Whether there is a comment with this ID on the record that `place` is about. */
export type IsSaved = (place: string, comment: string) => boolean;

/** The ID of the comment that these words of a draft become, whichever window sends them and however often. */
export const sentAs = ({ id: own, text: words }: Pick<Draft, 'id' | 'text'>): string => idFor(own, words.trim());

/** Nobody comes back to one after 90 days, and its record or its project can be gone. */
const LONGEST = 90 * 86_400_000;
/** Those that were not sent. */
const left = (all: readonly One[] = [], project: string, isSaved: IsSaved) =>
  all.filter(
    (own) =>
      Date.now() - Date.parse(own.at) < LONGEST && !(own.project === project && isSaved(own.place, sentAs(own.draft))),
  );

/** What is there now, and which window wrote it. */
type Kept = Draft & { readonly from: Turn };
const keptIn = (own: One): Kept => ({ ...own.draft, from: own.from });

export const draftsOn = (
  home: string,
  { project, user }: Omit<Place, 'place'>,
  isSaved: IsSaved,
): Record<string, Kept> =>
  Object.fromEntries(
    left(drafts.read(home), project, isSaved)
      .filter((own) => own.project === project && own.user === user)
      .map((own) => [own.place, keptIn(own)]),
  );

interface Write {
  readonly draft: Draft | null;
  readonly from: Turn;
  /** The last one that this window knew. */
  readonly was?: Turn | undefined;
}

/**
 * Puts one in the place of the one its window knew. What another window wrote there since stays, and `isOther` says when
 * that is in the way. One that was sent is nothing to keep.
 */
export function keepDraft(
  home: string,
  its: Place,
  { draft: now, from, was }: Write,
  isSaved: IsSaved,
): { now: Kept | null; isOther: boolean } {
  const mine =
    now && !isSaved(its.place, sentAs(now)) ? { ...its, draft: now, from, at: new Date().toISOString() } : undefined;
  let answer = { now: mine ? keptIn(mine) : null, isOther: false };
  drafts.change(home, (before) => {
    const all = left(before, its.project, isSaved);
    const there = all.find((own) => own.project === its.project && own.user === its.user && own.place === its.place);
    const isOwn = there?.from.window === from.window;
    const isFree = isOwn ? there.from.turn < from.turn : !there || isDeepStrictEqual(there.from, was);
    const isSame = !isOwn && isDeepStrictEqual(there?.draft, mine?.draft);
    if (there && (!isFree || isSame)) {
      answer = { now: keptIn(there), isOther: !isOwn && !isSame && mine !== undefined };
      return all;
    }
    const rest = all.filter((own) => own !== there);
    return mine ? [...rest, mine] : rest;
  });
  return answer;
}
