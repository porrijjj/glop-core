/**
 * Whose code the build puts into glop. Most licenses ask for their notice to come with every copy, so the notices of all of it
 * go into one file. The build stops when one is missing, or when others may not use and pass on the code everywhere.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { borrowed, type Notice } from './borrowed.ts';

/** Under each of these, anybody may use and pass on the code for anything, as long as its notice stays with it. */
const FREE = new Set(['0BSD', 'Apache-2.0', 'BlueOak-1.0.0', 'BSD-2-Clause', 'BSD-3-Clause', 'CC0-1.0', 'ISC', 'MIT']);
/** Those in `borrowed.ts` that are not one license by its usual name. Somebody has read them. */
const READ = new Set(['MIT and BSD-3-Clause', 'TextMate bundle', 'zlib and LGPL-2.1']);

const MODULES = join(import.meta.dirname, '../node_modules');
/** What the build tools add themselves is in no file. */
const added = (id: string) => id.replace(/^\0(?=(?:vite|rolldown)\/)/u, `${MODULES}/`);

/** Sees what really is in each build it is part of, also in its workers. */
export function shipping(): { files: ReadonlySet<string>; plugin: Plugin } {
  const files = new Set<string>();
  const seeing: Plugin = {
    name: 'shipping',
    enforce: 'pre',
    // Tailwind takes in the styles of packages itself, so the build never hears of them
    transform: {
      order: 'pre',
      filter: { id: /\.css$/u },
      handler: (code) => {
        for (const [, name = ''] of code.matchAll(/@import\s+['"](?![./])([^'"]+)/gu)) files.add(join(MODULES, name));
      },
    },
    generateBundle(_, bundle) {
      for (const one of Object.values(bundle)) {
        const from = one.type === 'chunk' ? one.moduleIds : one.originalFileNames;
        for (const id of from) files.add(id.startsWith('\0') ? added(id) : resolve(this.environment.config.root, id));
      }
    },
  };
  return { files, plugin: { ...seeing, config: () => ({ worker: { plugins: () => [seeing] } }) } };
}

interface Part {
  readonly folder: string;
  readonly name: string;
  readonly file: string;
}

/** Which file of which package it is. None for our own. */
function partOf(id: string): Part | undefined {
  const [, folder, name = '', file = ''] =
    /^(.*\/node_modules\/((?:@[^/]+\/)?[^/]+))\/([^?]*)/u.exec(id.replaceAll('\\', '/')) ?? [];
  if (folder !== undefined) return { folder, name, file };
  if (id.startsWith('\0')) throw new Error(`Nobody knows whose code the build adds as ${id.slice(1)}`);
  return undefined;
}

const COMMENT = /\/\*(?:(?!\*\/).)*copyright.*?\*\//gisu;
/** A package can also say at the code itself whom it took that from. */
function saidIn({ folder, file }: Part, known: string): string[] {
  const path = join(folder, file);
  if (!/\.[cm]?js$/u.test(file) || !existsSync(path)) return [];
  const comments = readFileSync(path, 'utf8').match(COMMENT) ?? [];
  return comments.filter((one) => !known.includes(/copyright.*/iu.exec(one)?.[0].trim() ?? ''));
}

function noticeOf(folder: string, parts: readonly Part[]): string {
  const saved = readdirSync(folder).filter((file) => /^(?:licen[cs]e|copying|notice)/iu.test(file));
  const text = saved.map((file) => readFileSync(join(folder, file), 'utf8')).join('\n\n');
  // What else Vite is made of stays in Vite
  const own = text.split('\n# Licenses of bundled dependencies')[0]?.trim() ?? '';
  return own && [own, ...new Set(parts.flatMap((part) => saidIn(part, own)))].join('\n\n');
}

/** Everybody whose code is in these files, each once. */
function noticesOf(files: Iterable<string>): Notice[] {
  const each = new Map<string, Notice>();
  const packages = Map.groupBy(
    [...files].flatMap((id) => partOf(id) ?? []),
    ({ folder }) => folder,
  );
  for (const [folder, parts] of packages) {
    const says = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as {
      name: string;
      version: string;
      license?: string;
    };
    const own = { name: says.name, license: says.license ?? 'none', text: noticeOf(folder, parts) };
    const others = parts.flatMap(({ name, file }) => borrowed(name, file) ?? []);
    for (const { name, license, text } of [own, ...others])
      each.set(`${name} ${says.version}`, { name: `${name} ${says.version}`, license, text });
  }
  return [...each.values()].toSorted((a, b) => a.name.localeCompare(b.name, 'en'));
}

const LINE = '='.repeat(80);

/** The text of the file, where whoever shares one notice stands above it together. `others` are in no file. */
export function notices(files: Iterable<string>, others: readonly Notice[] = []): string {
  const all = [...noticesOf(files), ...others];
  const wrong = all.flatMap(({ name, license, text }) => {
    if (text.trim() === '') return [`${name} has no notice`];
    const free = license.replaceAll(/[()]/gu, '').split(' OR ');
    return free.some((one) => FREE.has(one) || READ.has(one)) ? [] : [`${name} has the license ${license}`];
  });
  if (wrong.length > 0) throw new Error(`glop can't ship all of its code:\n${wrong.join('\n')}`);
  const sharing = Map.groupBy(all, ({ text }) => text.replaceAll('\r\n', '\n').trim());
  const each = [...sharing].map(([text, of]) => {
    const names = of.map(({ name, license }) => `${name} (${license})`);
    return `${LINE}\n${names.join('\n')}\n${LINE}\n\n${text}\n`;
  });
  return `glop includes code from others. Below is each one, with its license and notice.\n\n${each.join('\n')}`;
}
