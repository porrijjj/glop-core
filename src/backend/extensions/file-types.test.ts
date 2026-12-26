import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { entriesFor } from '#backend/files/entries.ts';
import { typeOf, workingCode } from '#backend/files/file-type.ts';
import { lacking } from '#backend/files/needed.ts';
import { newProject, put, remove } from '#backend/files/sample.ts';
import { type Content, measureWith } from '#backend/files/type-code.ts';
import { extensionsIn, finding, wrongFiles } from './file-types.ts';
import { findExtensions, list } from './installed.ts';
import { missingAmong } from './missing.ts';

const OWN = join(import.meta.dirname, '../../../extensions');

let folder = '';
beforeEach(() => {
  folder = newProject();
});
afterEach(() => {
  remove(folder);
});

/** Installs an extension with one type of file. `other` is what it says besides or instead of that. */
const bring = (id: string, backend: string, other: object = {}) => {
  const type = { id, name: 'Level', icon: 'grid', endings: { '.level.json': {} }, cover: true, backend: 'level.mjs' };
  const says = {
    format: 1,
    id,
    name: id,
    version: '1.0.0',
    about: 'Levels.',
    needs: [{ id: 'glop', version: '0.0.0' }],
  };
  put(folder, `some/${id}/extension.json`, JSON.stringify({ ...says, file_types: [{ ...type, ...other }] }));
  put(folder, `some/${id}/level.mjs`, backend);
  list.change(folder, (all) => [...all.filter((one) => one.id !== id), { id, folder: join(folder, 'some', id) }]);
};
const typesNow = () => finding(folder, extensionsIn(OWN))().types;

const contentOf = (text: string): Content => {
  const all = Buffer.from(text);
  return { size: all.length, read: (from, length) => all.subarray(from, from + length) };
};

/** What the type of a file finds out about it. */
function measured(file: string, text: string) {
  const type = typeOf(typesNow(), file);
  const code = type && workingCode(type);
  return code && measureWith(code, contentOf(text));
}

test('an extension brings a type of file, which decides nothing', () => {
  bring('level', 'export default { measure: (file) => JSON.parse(file.read(0, file.size).toString()) };');
  const types = typesNow();
  expect(typeOf(types, 'maps/harbor.json')?.id).toBe('json');
  expect(typeOf(types, 'maps/notes.xyz')).toBeUndefined();
  const tiles = '{ "width": 8, "height": 4, "more": { "tiles": 32 } }';
  expect(measured('maps/Harbor.LEVEL.json', tiles)?.more).toEqual({ tiles: 32 });
  expect(measured('harbor.level.json', '')).toBeUndefined();
  expect(() => measured('harbor.level.json', '{ "status": "done" }')).toThrow('status');
});

test('what is wrong with a type of file is said, and leaves out only that', () => {
  bring('halves', 'export default {', { endings: { '.half': {} } });
  bring('levels', 'export default {};', { page: 'page/level.js' });
  bring('maps', 'export default {};');
  const types = typesNow();
  expect(typeOf(types, 'harbor.half')?.code()).toHaveProperty('broken');
  expect(typeOf(types, 'harbor.level.json')?.id).toBe('levels/levels'); // the first one keeps it
  expect(typeOf(types, 'harbor.png')?.id).toBe('image');
  const wrong = wrongFiles(folder, extensionsIn(OWN));
  expect(wrong.get('halves')).toEqual([expect.stringContaining('File type halves: could not load level.mjs: ')]);
  expect(wrong.get('levels')).toEqual(['File type levels: missing page/level.js']);
  expect(wrong.get('maps')).toEqual([
    'File type maps will not be used for .level.json files in projects that also use levels (levels), which already handles them',
  ]);
});

test('a folder where an extension names a file stops nothing, and is said like a missing one', () => {
  const says = { backend: 'maps', page: 'page/maps', style: 'page/looks' };
  bring('maps', '', says);
  for (const place of Object.values(says)) put(folder, `some/maps/${place}/inside.txt`, 'A file');
  expect(typesNow().map(({ id }) => id)).toContain('image');
  const lost = Object.values(says).map((place) => `File type maps: missing ${place}`);
  expect(wrongFiles(folder, []).get('maps')).toEqual(lost);
  const paths = Object.values(says).map((place) => `${place}/inside.txt`);
  expect(findExtensions(folder)().map((maps) => missingAmong(paths, maps))).toEqual([lost]);
});

/** The type that such a file has in a project that uses these extensions. */
const typeWith = (...uses: string[]) => typeOf(entriesFor(typesNow(), new Set(uses)), 'harbor.level.json')?.id;

test('a project has the same types of files on every computer: only those of extensions it uses, whenever they were installed', () => {
  bring('maps', 'export default {};', { id: 'level' });
  bring('levels', 'export default {};', { id: 'level' });
  expect([typeWith(), typeWith('maps'), typeWith('maps', 'levels')]).toEqual(['json', 'maps/level', 'levels/level']);
});

test('a type of file is another one as soon as its code is, without a new start', async () => {
  bring('level', 'export default { measure: () => ({ seconds: 1 }) };');
  expect(measured('a.level.json', '1')).toEqual({ seconds: 1 });
  bring('level', 'export default { measure: () => ({ seconds: 20 }) };');
  await expect.poll(() => measured('a.level.json', '1')).toEqual({ seconds: 20 });
});

/** The first two pieces of a model, which say how long it is and what is in it. */
function glb(says: object): Buffer {
  const inside = Buffer.from(JSON.stringify(says));
  const head = Buffer.alloc(20);
  head.write('glTF');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(head.length + inside.length, 8);
  head.writeUInt32LE(inside.length, 12);
  head.write('JSON', 16);
  return Buffer.concat([head, inside]);
}

test('a model can only be handed in with every texture it names', () => {
  const images = [{ uri: 'dark%20wood.png' }, { uri: 'data:image/png;base64,' }, { bufferView: 0 }];
  put(folder, 'lamp.glb', glb({ images, buffers: [{ byteLength: 4 }] }));
  put(folder, 'dark wood.png', 'a picture');
  const types = finding(folder, extensionsIn(OWN))().types;
  expect(lacking(types, folder, ['lamp.glb'])).toEqual(['lamp.glb depends on dark wood.png; hand it in together']);
  expect(lacking(types, folder, ['lamp.glb', 'dark wood.png'])).toEqual([]);
});
