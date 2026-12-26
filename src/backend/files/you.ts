/** The user of this computer, and who that was before. They are the same in every project on it, and never have an account or a password. */
import { z } from 'zod';
import { AtHome } from './at-home.ts';
import { user } from './formats.ts';
import { saved } from './json.ts';
import { id } from './pieces.ts';

const person = z.strictObject({ id, name: user.says.shape.name, color: user.says.shape.color.unwrap() });
export type You = Readonly<z.infer<typeof person>>;
/** `others` were it before, each as they were last. */
const format = person.extend({ others: z.array(person).exactOptional() });
/** Whoever deletes it is a new person on every team from then on. */
const KEEP = 'Fix it instead of deleting it, or you will be treated as a new user in every project';
const you = new AtHome('you.json', saved(1, format), KEEP);

/** The first is who it is now. */
function everybody(all: z.infer<typeof format> | undefined): readonly You[] {
  if (!all) return [];
  const { others = [], ...now } = all;
  return [now, ...others];
}

/** `home` is the folder of somebody on this computer. None until they have said it. */
export const youOn = (home: string): You | undefined => knownOn(home)[0];

/** The same for whoever can do without it. `why` is set when nobody can read who that is. */
export function triedYou(home: string): { readonly you?: You | undefined; readonly why?: string } {
  const { saved: all, ...rest } = you.tried(home);
  return { you: everybody(all)[0], ...rest };
}

/** Everybody who was set up on this computer, so they can come back before they are in any project. */
export const knownOn = (home: string): readonly You[] => everybody(you.read(home));

/** Remembers what `work` makes of whoever it was before. */
export function beOn(home: string, work: (before: You | undefined) => You): You {
  const { others: _, ...now } = you.change(home, (before) => {
    const known = everybody(before);
    const next = work(known[0]);
    return { ...next, others: known.filter((one) => one.id !== next.id) };
  });
  return now;
}
