/** Which projects on this computer need an extension. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { parsed, Unreadable } from '#backend/files/json.ts';
import { knownOn } from '#backend/files/known.ts';
import { PROJECT } from '#backend/files/places.ts';

const NEEDS = z.looseObject({ extensions: z.array(z.looseObject({ id: z.string() })) });

/** Only what a project says itself. One that nobody can read right now is no reason to stop. */
function uses(project: string, id: string): boolean {
  try {
    const { data } = NEEDS.safeParse(parsed(readFileSync(join(project, PROJECT), 'utf8')));
    return data?.extensions.some((one) => one.id === id) === true;
  } catch (error) {
    if (error instanceof Unreadable || (error instanceof Error && 'code' in error)) return false;
    throw error;
  }
}

/** `project` is the one that somebody is in, which glop can still know nothing of. */
export function projectsWith(home: string, id: string, project: string | undefined): string[] {
  const projects = new Set([
    ...(project === undefined ? [] : [project]),
    ...knownOn(home).saved.map(({ folder }) => folder),
  ]);
  return [...projects].filter((one) => uses(one, id));
}
