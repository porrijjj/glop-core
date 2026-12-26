/**
 * Whose code lies in a package that is not from its own authors, and the notice of theirs that the package leaves out. A file
 * in one of these folders that nobody is known for stops the build, so somebody looks where it is from.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Notice {
  readonly name: string;
  readonly license: string;
  readonly text: string;
}

const saved = (file: string) => readFileSync(join(import.meta.dirname, 'notices', `${file}.txt`), 'utf8');

/** What the installer is made of beside glop. No file here says whose that is. */
export const installers = (): Notice => ({
  name: 'NSIS and its plug-ins, in the installer',
  license: 'zlib and LGPL-2.1',
  text: saved('installer'),
});

const LIBS = 'examples/jsm/libs/';
/** What three.js has from others, by how its files start. */
const DECODERS: Readonly<Record<string, readonly [name: string, license: string, file: string]>> = {
  'basis/': ['Basis Universal', 'Apache-2.0', 'basis-universal'],
  'draco/': ['Draco', 'Apache-2.0', 'draco'],
  'ktx-parse.': ['KTX-Parse', 'MIT', 'ktx-parse'],
  meshopt_: ['meshoptimizer', 'MIT', 'meshoptimizer'],
  'zstddec.': ['zstddec and Zstandard', 'MIT and BSD-3-Clause', 'zstddec'],
};

function decoder(file: string): Notice | undefined {
  const found = Object.entries(DECODERS).find(([start]) => file.startsWith(start));
  if (!found) return undefined;
  const [name, license, notice] = found[1];
  return { name, license, text: saved(notice) };
}

/** The grammars whose notice is only in the README of where they are from. */
const TEXTMATE = new Set(['toml', 'yaml']);
/** One after the other: which files it is about, the address and name of the license, and its text. */
const EACH =
  /={50,}\nFiles:(?<files>.*?)\nLicense:.*?(?:\nSPDX:(?<license>[^\n]*))?\n-{50,}\n(?<text>.*?)(?=\n={50,}\nFiles:|$)/gsu;

/** `tm-grammars` is where all grammars of Shiki are from, and has the notice of each. */
function grammar(file: string): Notice | undefined {
  const id = file.replace(/\.mjs$/u, '');
  const name = `Grammar for ${id}`;
  if (TEXTMATE.has(id)) return { name, license: 'TextMate bundle', text: saved('textmate') };
  const all = readFileSync(new URL('NOTICE', import.meta.resolve('tm-grammars')), 'utf8');
  for (const { groups: { files = '', license = 'none', text = '' } = {} } of all.matchAll(EACH))
    if (files.split(/[\s,]+/u).includes(`${id}.json`)) return { name, license: license.trim(), text };
  return undefined;
}

const FOLDERS = [
  { of: 'three', folder: LIBS, whose: decoder },
  { of: '@shikijs/langs', folder: 'dist/', whose: grammar },
];

/** None when the file is from the authors of the package. */
export function borrowed(from: string, file: string): Notice | undefined {
  const one = FOLDERS.find(({ of, folder }) => of === from && file.startsWith(folder));
  if (!one) return undefined;
  const { name, license, text } = one.whose(file.slice(one.folder.length)) ?? { name: file, license: 'none', text: '' };
  return { name: `${name}, in ${from}`, license, text };
}
