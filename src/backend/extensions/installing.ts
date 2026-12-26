/** Installs an extension on this computer, and takes it off again. */
import { existsSync, readdirSync, realpathSync, rmSync, statSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { EXTENSION, extensionIn, idIn, type InstalledExtension } from '#backend/files/extension.ts';
import { newId } from '#backend/files/ids.ts';
import { Unreadable } from '#backend/files/json.ts';
import { inWords, NotSaved } from '#backend/files/write.ts';
import { allIn, contentIn, homeOf, type Known, list } from './installed.ts';
import { missingAmong } from './missing.ts';
import { prepared } from './preparing.ts';
import type { Got, World } from './source.ts';
import { extensionFiles, unpack } from './unpacked.ts';

function calledIn(content: string, from: string): string | undefined {
  try {
    return idIn(content);
  } catch (error) {
    if (error instanceof Unreadable) throw new NotSaved(`Cannot read ${EXTENSION} in ${from}: ${error.message}`);
    throw error;
  }
}

/** An extension by the ID it gives itself. Refuses one that nobody could use. */
function usable(folder: string, content: string | undefined, from: string): InstalledExtension {
  if (content === undefined) throw new NotSaved(`No extension found in ${from}: missing ${EXTENSION}`);
  const id = calledIn(content, from);
  if (id === undefined) throw new NotSaved(`${EXTENSION} in ${from} is missing a valid id`);
  const extension = extensionIn(id, folder, content);
  if (extension.why !== undefined) throw new NotSaved(extension.why);
  return extension;
}

const isOwn = ({ from }: Known) => from !== undefined;

/** From now on this one counts. Until then the one before did, so there is never half of one. */
function count(home: string, now: Known): void {
  list.change(home, (all) => {
    const before = all.find(({ id }) => id === now.id);
    if (before && isOwn(before) && before.folder !== now.folder) leave(before.folder);
    // It keeps its place, since the first one that brings a file ending has it
    return before ? all.map((one) => (one === before ? now : one)) : [...all, now];
  });
}

/** Does something with a folder that another program can be using. It is tried again when the next one is installed. */
function attempt(work: () => void): void {
  try {
    work();
  } catch (error) {
    if (!(error instanceof Error && 'code' in error)) throw error;
  }
}

const drop = (folder: string) => {
  attempt(() => {
    rmSync(folder, { recursive: true, force: true });
  });
};

/** Its tools can still run, and an agent can still read its guide, so `tidy` counts from now on. */
const leave = (folder: string) => {
  attempt(() => {
    utimesSync(folder, new Date(), new Date());
  });
};

/** Nothing takes longer than this to be installed, or goes on longer with a version that was replaced. */
const LONG = 24 * 60 * 60 * 1000;

const foldersIn = (folder: string) =>
  existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? join(folder, one.name) : []))
    : [];

/** Deletes the versions that were replaced, and what a glop left that was stopped halfway. */
function tidy(home: string): void {
  const kept = new Set(list.read(home).map(({ folder }) => folder));
  for (const folder of foldersIn(allIn(home)).flatMap(foldersIn))
    if (!kept.has(folder) && Date.now() - statSync(folder).mtimeMs > LONG) drop(folder);
}

interface Installing {
  readonly extension: InstalledExtension;
  /** Why its tools can't run yet. The next one that somebody starts tries it again. */
  readonly why: string | undefined;
}

/** Gives what they were prepared with, or why that went wrong. */
async function trying(home: string, extension: InstalledExtension, world: World, anew = false) {
  try {
    const mark = await prepared(home, extension, world, anew);
    return { why: undefined, done: mark === undefined ? {} : { prepared: mark } };
  } catch (error) {
    if (!(error instanceof NotSaved)) throw error;
    return { why: error.message, done: {} };
  }
}

/** Can refuse it before anything of it is written or runs. */
type Check = (extension: InstalledExtension, folder: string) => void;

/** From now on it is used from this folder, however somebody wrote that. What was prepared there stays, unless it is `anew`. */
export async function installFrom(
  home: string,
  named: string,
  world: World,
  { check, anew }: { readonly check: Check; readonly anew: boolean },
) {
  const folder = realpathSync.native(named);
  const extension = usable(folder, contentIn(folder), folder);
  check(extension, folder);
  const { why, done } = await trying(home, extension, world, anew);
  count(home, { id: extension.id, folder, ...done });
  return { extension, why, folder };
}

/**
 * Puts it into a folder of glop first. Nobody works on it there, so one with problems, or without a file it names, is refused.
 * One whose tools can't be prepared doesn't take the place of another, but it is better than none, since its assets can be
 * shown.
 */
export async function installZip(
  home: string,
  { zip, from }: Pick<Got, 'zip' | 'from'>,
  world: World,
  check: Check,
): Promise<Installing> {
  const files = extensionFiles(zip, from);
  const content = files
    .find(({ path }) => path === EXTENSION)
    ?.read()
    .toString();
  const { id } = usable(from, content, from);
  const folder = join(homeOf(home, id), newId());
  const extension = usable(folder, content, from);
  const { name, version = '' } = extension;
  const paths = files.map(({ path }) => path);
  const problems = [...extension.problems, ...missingAmong(paths, extension)];
  if (problems.length > 0)
    throw new NotSaved([`${name} ${version} from ${from} has problems and was not installed`, ...problems].join('\n'));
  check(extension, folder);
  tidy(home);
  try {
    inWords(home, () => {
      unpack(files, folder);
    });
    const { why, done } = await trying(home, extension, world);
    if (why !== undefined && list.read(home).some((one) => one.id === id))
      throw new NotSaved(`${why}\nThe previous version was kept`);
    count(home, { id, folder, from, ...done });
    return { extension, why };
  } catch (error) {
    drop(folder);
    throw error;
  }
}

/** Gives where it was, or nothing when it wasn't there. A folder that somebody works in stays as it is. */
export function uninstall(home: string, id: string): { readonly kept: string | undefined } | undefined {
  const found = list.read(home).find((one) => one.id === id);
  if (!found) return undefined;
  list.change(home, (all) => all.filter((one) => one.id !== id));
  if (!isOwn(found)) return { kept: found.folder };
  drop(found.folder); // another version can just be on its way
  tidy(home);
  return { kept: undefined };
}
