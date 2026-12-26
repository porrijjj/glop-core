/** The made-up projects of the answer sheet, as the old version saved them. */
import { mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { extensionIn, type InstalledExtension } from '#backend/files/extension.ts';
import { newProject } from '#backend/files/sample.ts';
import { extensionFrom } from './extension.ts';
import type { Area } from './old-area.ts';

type Input = Readonly<Record<string, { readonly text: string; readonly at?: number }>>;
const SHEET = join(import.meta.dirname, '../../src/backend/answers/sheet/records');
const HOME = 'project/';

const inputOf = (name: string) => JSON.parse(readFileSync(join(SHEET, `${name}.project.json`), 'utf8')) as Input;

/** The areas of its assets. */
export const installedOf = (name: string): InstalledExtension[] =>
  Object.entries(inputOf(name)).flatMap(([place, { text }]) => {
    if (!place.endsWith('/area.json')) return [];
    const { id } = JSON.parse(text) as { readonly id: string };
    return [extensionIn(id, dirname(place), JSON.stringify({ format: 1, ...extensionFrom(text) }))];
  });
export const areasOf = (name: string): Area[] =>
  installedOf(name).flatMap(({ forAssets }) => (forAssets ? [{ extension: forAssets, icon: 'star' }] : []));

/** Puts an old project into a folder, or only some of its files. Those it converts all end like this. */
export function open(name: string, which = /\.jsonl?$/u): string {
  const root = newProject();
  const wanted = Object.entries(inputOf(name)).filter(([place]) => place.startsWith(HOME) && which.test(place));
  for (const [place, { text, at }] of wanted) {
    const file = join(root, place.slice(HOME.length));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    if (at !== undefined) utimesSync(file, at, at);
  }
  return root;
}
