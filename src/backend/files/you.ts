/** The user of this computer, and who that was before. They are the same in every project on it, and never have an account or a password. */
import { z } from 'zod';
import { AtHome } from './at-home.ts';
import { user } from './formats.ts';
import { id } from './pieces.ts';

const person = z.strictObject({ id, name: user.says.shape.name, color: user.says.shape.color.unwrap() });
export type You = Readonly<z.infer<typeof person>>;
/** `others` were it before, each as they were last. */
const format = person.extend({ others: z.array(person).exactOptional() });
const you = new AtHome('you.json', format);

/** The first is who it is now. */
function everybody(saved: z.infer<typeof format> | undefined): readonly You[] {
  if (!saved) return [];
  const { others = [], ...now } = saved;
  return [now, ...others];
}

/** `home` is the folder of somebody on this computer. None until they have said it. */
export const youOn = (home: string): You | undefined => knownOn(home)[0];

/** Everybody who was set up on this computer, so they can come back before they are in any project. */
export const knownOn = (home: string): readonly You[] => everybody(you.read(home));

/** Remembers what `work` makes of whoever it was before. */
export function beOn(home: string, work: (before: You | undefined) => You): You {
  const { others: _, ...now } = you.change(home, (saved) => {
    const known = everybody(saved);
    const next = work(known[0]);
    return { ...next, others: known.filter((one) => one.id !== next.id) };
  });
  return now;
}
