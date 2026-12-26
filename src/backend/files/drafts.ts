/** What the user of this computer writes and hasn't sent. It is in no project, where it would end up in Git. */
import { z } from 'zod';
import { AtHome } from './at-home.ts';
import { anything, id, moment, text } from './pieces.ts';

const draft = z.strictObject({
  text,
  spot: anything.exactOptional(),
  sent: z.strictObject({ what: z.string(), id }).exactOptional(),
});
export type Draft = Readonly<z.infer<typeof draft>>;

/** Whose it is, and where they write it. `project` is the ID it has on this computer. */
const place = z.strictObject({ project: z.string(), user: id, place: text });
type Place = Readonly<z.infer<typeof place>>;

const format = z.array(place.extend({ draft, at: moment }));
const drafts = new AtHome('drafts.json', format);

/** Nobody comes back to one after 90 days, and its record or its project can be gone. */
const LONGEST = 90 * 86_400_000;
const isYoung = ({ at }: { at: string }) => Date.now() - Date.parse(at) < LONGEST;

export const draftsOn = (home: string, { project, user }: Omit<Place, 'place'>): Record<string, Draft> =>
  Object.fromEntries(
    (drafts.read(home) ?? [])
      .filter((one) => one.project === project && one.user === user && isYoung(one))
      .map((one) => [one.place, one.draft]),
  );

/** Puts one in the place of what it `was`. When it says something else by now, it stays, and is given back. */
export function keepDraft(home: string, its: Place, was: readonly string[], now: Draft | null): Draft | undefined {
  let other: Draft | undefined;
  drafts.change(home, (before = []) => {
    const isIt = (one: Place) => one.project === its.project && one.user === its.user && one.place === its.place;
    const young = before.filter(isYoung);
    const there = young.find(isIt)?.draft;
    if (there && !was.includes(there.text)) {
      other = there;
      return young;
    }
    const rest = young.filter((one) => !isIt(one));
    return now ? [...rest, { ...its, draft: now, at: new Date().toISOString() }] : rest;
  });
  return other;
}
