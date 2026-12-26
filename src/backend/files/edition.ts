/**
 * Keeps a glop away from a project that another one saved, before it writes anything there.
 *
 * Every file says its own `format`, which is how to read that file. The project has a number as well, for all of them
 * together: its edition. A glop that doesn't know it can't use anything in the project. It rises by one whenever the
 * format of any kind of file does, and also when an older glop would refuse what this one writes, such as a new field.
 *
 * Whoever raises a number keeps to three rules, since Git can bring an old file into a new project at any time:
 *
 * 1. A new format never gives a field or a value that was there before another meaning. It uses another name. Git can mix an
 *    old and a new version of one file, which then says the new number while a line in it is old. That has to be refused, and
 *    never misread.
 * 2. Whatever converts a project writes its edition last. When it stops halfway, the project still counts as older, nobody
 *    can work in it, and running it again does the rest. So it leaves every file alone that it has converted before.
 * 3. It can also run on a project that has the new edition already, for old files that came in with a merge.
 *
 * Nothing converts a project yet. What does would begin where `whyOther` finds an older one.
 */
import { z } from 'zod';
import { parsed, Unreadable } from './json.ts';

/** The one that this glop reads and writes. */
export const EDITION = 1;

/** Only this field, since any other can be another one there. */
const SAYS = z.looseObject({ edition: z.int().default(0) });

/**
 * Why this glop can't use a project, by the text of its project.json. None as well when nobody can read that, which is said
 * where it is read as a whole.
 */
export function whyOther(text: () => string): string | undefined {
  try {
    const its = SAYS.safeParse(parsed(text())).data?.edition;
    if (its === undefined || its === EDITION) return undefined;
    return its > EDITION
      ? 'This project requires a newer version of glop. Update glop to open it'
      : 'This project was saved with an older version of glop and cannot be opened by this version';
  } catch (error) {
    if (error instanceof Unreadable || (error instanceof Error && 'code' in error)) return undefined;
    throw error;
  }
}
