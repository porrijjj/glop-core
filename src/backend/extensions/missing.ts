/** Finds what an extension names and doesn't have. It only looks whether each file is there, and starts nothing. */
import { existsSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import type { InstalledExtension } from '#backend/files/extension.ts';
import { OWN_FILE } from '#backend/files/run.ts';
import { addressOf, asFile, isAddress } from '#backend/rules/files.ts';
import { list } from './installed.ts';

/** What is at a path. Only what a tool starts with can be a folder, such as one with a project of its language. */
type At = 'file' | 'folder' | undefined;
type Look = (path: string) => At;

/** Whether there is a file. One that nobody may look at is as good as none. */
export function isFile(file: string): boolean {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

const onDisk =
  (folder: string): Look =>
  (path) => {
    const file = join(folder, path);
    if (isFile(file)) return 'file';
    return existsSync(file) ? 'folder' : undefined;
  };

const say = (what: string, paths: readonly string[]): string[] =>
  [...new Set(paths)].map((path) => `${what}: missing ${path}`);
const lostWith =
  (look: Look) =>
  (what: string, paths: readonly string[]): string[] =>
    say(
      what,
      paths.filter((path) => look(path) !== 'file'),
    );

type FileType = InstalledExtension['fileTypes'][number];
type Drawn = InstalledExtension['views' | 'sections' | 'propertyKinds'][number];
/** What it calls whatever draws something other than a file. */
export type Draws = 'View' | 'Section' | 'Property kind';

const lostOf = (look: Look, what: string, all: readonly (string | undefined)[]): string[] =>
  lostWith(look)(
    what,
    all.filter((path) => path !== undefined),
  );
const lostOfType = (look: Look, { id, backend, page, style }: FileType) =>
  lostOf(look, `File type ${id}`, [backend, page, style]);
const lostOfDrawn = (look: Look, what: Draws, { id, page, style }: Drawn) =>
  lostOf(look, `${what} ${id}`, [page, style]);

/** The files of one type of file, and those of a view, a section or a kind of property. */
export const missingOf = (folder: string, type: FileType): string[] => lostOfType(onDisk(folder), type);
export const missingOfDrawn = (folder: string, what: Draws, one: Drawn): string[] =>
  lostOfDrawn(onDisk(folder), what, one);

/**
 * Each in one sentence, with what names it. What a tool starts can be something that only its preparation makes, so that
 * counts once it `isReady`.
 */
function allLost(
  look: Look,
  isReady: boolean,
  { guide, prepare, forAssets, fileTypes, views, sections, propertyKinds }: InstalledExtension,
): string[] {
  const { validations = [], tools = [] } = forAssets ?? {};
  const lost = lostWith(look);
  const listed = ({ files = [] }: (typeof validations)[number] | (typeof tools)[number]) =>
    files.map((file) => addressOf(asFile(file))).filter((path) => !isAddress(path));
  const unstarted = ({ id, run }: (typeof tools)[number]) =>
    say(`Tool ${id}`, isReady ? run.filter((word) => OWN_FILE.test(word) && look(word) === undefined) : []);
  return [
    ...lost('Guide', guide === undefined ? [] : [guide]),
    ...prepare.flatMap(({ lock }) => lost('Prepare lockfile', [lock])),
    ...validations.flatMap((one) => lost(`Validation ${one.id}`, listed(one))),
    ...tools.flatMap((one) => lost(`Tool ${one.id}`, listed(one)).concat(unstarted(one))),
    ...fileTypes.flatMap((one) => lostOfType(look, one)),
    ...views.flatMap((one) => lostOfDrawn(look, 'View', one)),
    ...sections.flatMap((one) => lostOfDrawn(look, 'Section', one)),
    ...propertyKinds.flatMap((one) => lostOfDrawn(look, 'Property kind', one)),
  ];
}

/** Those of one on this computer. */
export const missingIn = (home: string, extension: InstalledExtension): string[] =>
  allLost(
    onDisk(extension.folder),
    extension.prepare.length === 0 || list.read(home).find(({ id }) => id === extension.id)?.prepared !== undefined,
    extension,
  );

/** The same for one that is only a ZIP yet, with the files at these paths. */
export function missingAmong(paths: readonly string[], extension: InstalledExtension): string[] {
  const files = new Set(paths);
  const folders = new Set([
    '.',
    ...paths.flatMap((path) => path.split('/').map((_, n, names) => names.slice(0, n).join('/'))),
  ]);
  const look = (named: string): At => {
    const path = posix.normalize(named).replace(/\/$/u, '');
    if (files.has(path)) return 'file';
    return folders.has(path) ? 'folder' : undefined;
  };
  return allLost(look, extension.prepare.length === 0, extension);
}
