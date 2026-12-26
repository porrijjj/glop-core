/** Starts what an extension brings, and what its tools need once before. Nothing of it runs unless somebody installs it or names one of its tools. */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { InstalledExtension } from '#backend/files/extension.ts';
import { alone } from '#backend/files/lock.ts';
import { OWN_FILE } from '#backend/files/run.ts';
import { NotSaved } from '#backend/files/write.ts';
import { type Known, list } from './installed.ts';
import { programFor, programIn } from './programs.ts';
import { hashOf, type World } from './source.ts';

interface Running {
  /** Where it runs. */
  readonly folder: string;
  readonly isAside: boolean;
  readonly world: World;
  /** What somebody typed. It is about the folder they are in, so nothing in it means a file of the extension. */
  readonly typed?: readonly string[];
}

/** Gives how it ended, where 0 means that it worked. */
export async function start(
  home: string,
  extension: InstalledExtension,
  [first = '', ...rest]: readonly string[],
  { folder, isAside, world, typed = [] }: Running,
): Promise<number> {
  const whole = (word: string) => (OWN_FILE.test(word) ? join(extension.folder, word) : word);
  const program = OWN_FILE.test(first) ? whole(first) : await programFor(home, extension, first, world);
  try {
    return await world.run(program, [...rest.map(whole), ...typed], { folder, isAside });
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    throw new NotSaved(`Could not start ${program}: ${why}`, { cause: error });
  }
}

/** Changes when something has to be prepared again. None when nothing ever has to. */
function markOf(extension: InstalledExtension): string | undefined {
  const { folder, name, prepare } = extension;
  if (prepare.length === 0) return undefined;
  const steps = prepare.map(({ run, lock }) => {
    const file = join(folder, lock);
    if (statSync(file, { throwIfNoEntry: false })?.isFile() !== true)
      throw new NotSaved(`Cannot prepare ${name}: missing ${lock}`);
    const [first = ''] = run;
    const program = OWN_FILE.test(first) ? first : programIn(extension, first).sha256;
    return [run, program, hashOf(readFileSync(file))];
  });
  return hashOf(Buffer.from(JSON.stringify(steps)));
}

const knownMark = (home: string, folder: string) => list.read(home).find((one) => one.folder === folder)?.prepared;

const change = (home: string, folder: string, work: (one: Known) => Known) =>
  list.change(home, (all) => all.map((one) => (one.folder === folder ? work(one) : one)));

const forget = (home: string, folder: string) =>
  change(home, folder, (one) => {
    const { prepared: _, ...others } = one;
    return others;
  });
/** One that isn't installed yet gets its mark when it is. */
const remember = (home: string, folder: string, mark: string) =>
  change(home, folder, (one) => ({ ...one, prepared: mark }));

async function runSteps(home: string, extension: InstalledExtension, world: World): Promise<void> {
  const { folder, name } = extension;
  world.tell(`Preparing ${name}`);
  for (const { run } of extension.prepare) {
    world.tell(`Running ${run.join(' ')} in ${folder}`);
    const code = await start(home, extension, run, { folder, isAside: true, world });
    if (code !== 0) throw new NotSaved(`Cannot prepare ${name}: ${run.join(' ')} ended with code ${code}`);
  }
}

/**
 * Runs what its tools need once, and gives a mark for it. What was prepared with the same mark stays as it is, unless it has
 * to be done `anew`. Only one glop at a time prepares an extension.
 */
export function prepared(
  home: string,
  extension: InstalledExtension,
  world: World,
  anew = false,
): Promise<string | undefined> {
  const { id, folder, name } = extension;
  const isDone = () => !anew && markOf(extension) === knownMark(home, folder);
  if (isDone()) return Promise.resolve(knownMark(home, folder));
  return alone(home, `prepare-${id}`, {
    waits: () => {
      world.tell(`Another glop process is preparing ${name}; waiting for it to finish`);
    },
    work: async () => {
      const mark = markOf(extension);
      if (isDone()) return mark;
      forget(home, folder); // since half of it could be done
      if (mark === undefined) return mark;
      await runSteps(home, extension, world);
      remember(home, folder, mark);
      return mark;
    },
  });
}
