/** The projects that somebody opened or made on this computer, the last one first. */
import { realpathSync } from 'node:fs';
import { basename } from 'node:path';
import { z } from 'zod';
import { ListAtHome } from './list-at-home.ts';

/** Its ID is in the addresses of the page, so it stays the same. Two checkouts of one project have two. */
const known = z.strictObject({ id: z.string().min(1), folder: z.string().min(1) });
export type Known = Readonly<z.infer<typeof known>>;
const projects = new ListAtHome('projects.json', 'projects', 1, known);

/** `why` is set when nobody can read which ones those are. That stops none of them, so glop goes on without the list. */
export const knownOn = (home: string): { readonly saved: readonly Known[]; readonly why?: string } =>
  projects.tried(home);

/** An ID after the name of its folder that no other has. */
function idFor(folder: string, others: readonly Known[]): string {
  const name = basename(folder) || 'project';
  for (let n = 1; ; n += 1) {
    const id = n > 1 ? `${name}-${n}` : name;
    if (!others.some((one) => one.id === id)) return id;
  }
}

/**
 * Remembers the project in a folder. While nobody can read those that were remembered, that is only until glop ends, and its
 * ID is one that none of the `others` has.
 */
export function know(home: string, folder: string, others: readonly Known[] = []): Known {
  const own = realpathSync.native(folder); // however somebody wrote it
  const isIt = (one: Known) => one.folder === own;
  const {
    saved: [last],
    why,
  } = knownOn(home);
  if (why !== undefined) return others.find(isIt) ?? { id: idFor(own, others), folder: own };
  if (last && isIt(last)) return last;
  let found: Known | undefined;
  projects.change(home, (all) => {
    found = all.find(isIt) ?? { id: idFor(own, all), folder: own };
    return [found, ...all.filter((one) => !isIt(one))];
  });
  return found ?? { id: idFor(own, []), folder: own };
}
