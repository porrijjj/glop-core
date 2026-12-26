import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { know } from '#backend/calls/at-home.ts';
import { findExtensions } from '#backend/calls/installed.ts';
import { Here } from '#backend/calls/here.ts';
import { bakery, EXTENSION, INSTALLED, newProject, put, putProject, remove, zipOf } from '#backend/calls/sample.ts';
import { command } from '#ways/command.ts';

const REPO = 'https://github.com/bakers/pies';
const [OLD, NEW] = ['a'.repeat(40), 'b'.repeat(40)];

let project: ReturnType<typeof bakery>;
let [home, folder] = ['', ''];
let told: string[] = [];
let web = new Map<string, Buffer>();
beforeEach(() => {
  project = bakery();
  [home, folder] = [newProject(), newProject()];
  told = [];
  web = new Map();
  begin = () => Promise.resolve();
});
afterEach(() => {
  project.end();
  [home, folder].forEach(remove);
});

const get = (address: string) => {
  const file = web.get(address);
  return file ? Promise.resolve(file) : Promise.reject(new Error(`Nobody expected ${address}`));
};
const finds = () => ({ ...INSTALLED(), extensions: findExtensions(home)(), types: [] });
const programs = { page: '', start: () => {}, browse: () => Promise.resolve(false) };
/** What happens while a program runs. */
let begin: () => Promise<unknown> = () => Promise.resolve();
const starts = async (program: string) => {
  told.push(`Started ${program}`);
  await begin();
  return 0;
};
const terminal = {
  env: {},
  input: () => '',
  tell: (line: string) => told.push(line),
  get,
  run: starts,
  programs,
  guides: '',
  own: [],
};
const run = async (...argv: string[]) => (await command(argv, { ...terminal, folder: project.root, home }, finds)).text;
/** What the list says under the extension, since none of these brings the file of its tool. */
const LOST = '\n  Tool mixer: missing ./mixer.py';
/** What the extension says. */
const saying = (other: object) => JSON.stringify({ ...EXTENSION, id: 'pies', name: 'Pies', ...other });
/** A ZIP of it, with the file of its tool. */
const packed = (other: object, files: Readonly<Record<string, string>> = {}) =>
  zipOf({ 'extension.json': saying(other), 'mixer.py': '', ...files });
const say = (other: object) => {
  writeFileSync(join(folder, 'extension.json'), saying(other));
};
const needed = () => readFileSync(join(project.root, 'glop/project.json'), 'utf8');
/** All that glop has of it. */
const own = () => {
  const all = join(home, '.glop/extensions/pies');
  return existsSync(all) ? readdirSync(all) : [];
};

test('an extension in a folder counts from its first day on, and so does each change of it', async () => {
  expect(await run('install', folder)).toContain('missing extension.json');
  say({ needs: [{ id: 'glop', version: '900.0.0' }] });
  expect(await run('install', folder)).toContain('Pies requires glop 900.0.0');
  expect(await run('extensions')).toBe('No extensions installed');
  say({});
  const here = new Here([{ id: 'bakery', folder: project.root }], finds, home);
  await here.look('bakery');
  expect(await run('install', folder)).toMatch(
    /^Installed Pies 1\.2\.0 \(pies\)[^]*Added Pies 1\.2\.0 \(pies\) to this project/u,
  );
  await here.look('bakery'); // which one that runs already does by itself
  expect(await here.ask('bakery', ({ setup }) => [...setup.withAssets.keys()])).toContain('pies');
  here.close();
  expect(await run('install', folder)).not.toContain('to this project');
  say({ version: '1.1.0' });
  expect(await run('project')).toContain('Pies 1.1.0 is older than required (1.2.0)');
  expect(await run('uninstall', 'pies')).toContain('was not modified');
  expect(await run('uninstall', 'pies')).toContain('is not installed');
  web.set('https://example.com/cakes.zip', zipOf({ 'extension.json': JSON.stringify(EXTENSION), 'mixer.py': '' }));
  const from = 'https://example.com/cakes.zip';
  const needs = [
    { id: 'pies', version: '1.2.0' },
    { id: 'cakes', version: '1.0.0', from },
  ];
  putProject(project.root, { extensions: needs });
  const some = await run('install');
  expect(some).toContain('Extension pies is not installed. No download URL is recorded in this project');
  expect(some).toContain('Installed Cakes 1.2.0 (cakes)'); // though the first one could not be
});

test('everybody gets the version of a repo that the project was given', async () => {
  web.set(
    `${REPO}.git/info/refs?service=git-upload-pack`,
    Buffer.from(
      `001e# service=git-upload-pack\n0000003f${OLD} refs/heads/main\n003f${OLD} refs/tags/v1.9.0\n` +
        `003f${OLD} refs/tags/v1.10.0\n0042${NEW} refs/tags/v1.10.0^{}\n003d${OLD} refs/tags/next\n0000`,
    ),
  );
  const files = { 'pies-b/extension.json': saying({ version: '1.10.0' }), 'pies-b/mixer.py': '' };
  web.set(`${REPO}/archive/${NEW}.zip`, zipOf(files));
  expect(await run('install', REPO)).toContain(`Added Pies 1.10.0 (pies) to this project from ${REPO}/tree/${NEW}`);
  expect(told).toEqual([`Downloading ${REPO}/tree/${NEW}`, expect.stringContaining('run with your full permissions')]);
  expect(await run('extensions')).toBe(`Pies 1.10.0 (pies) from ${REPO}/tree/${NEW}`);
  web.clear();
  const other = bakery();
  const there = await command(['install', 'pies'], { ...terminal, folder: other.root, home }, finds);
  expect(there.text).toContain(`Added Pies 1.10.0 (pies) to this project from ${REPO}/tree/${NEW}`);
  other.end();
  web.set(`${REPO}/archive/${NEW}.zip`, zipOf(files));
  await run('uninstall', 'pies');
  expect(own()).toEqual([]);
  expect(await run('project')).toContain(`Run glop install pies in this project to get it from ${REPO}/tree/${NEW}`);
  const before = needed();
  expect(await run('install')).toContain('Installed Pies 1.10.0 (pies)');
  expect(await run('install')).toContain('pies is already installed');
  expect(needed()).toBe(before);
});

test('a new version takes the place of the old one only when it is whole', async () => {
  const at = join(folder, 'pies.zip');
  writeFileSync(at, packed({}));
  await run('install', at);
  const before = own();
  const good = { 'extension.json': saying({ version: '1.3.0' }), 'mixer.py': '', 'art/pie.txt': 'Crunchy.' };
  const damaged = zipOf(good);
  damaged.write('Soggy', damaged.indexOf('Crunchy.'));
  const bad: [Buffer, string][] = [
    [zipOf({ ...good, '../../out.txt': 'Hi' }), 'use a relative path inside the folder'],
    [zipOf({ ...good, 'art/PIE.txt': 'Hi' }), 'collide on case-insensitive file systems'],
    [damaged, 'art/pie.txt is corrupted'],
    [zipOf(good).subarray(0, -30), 'corrupted or incomplete'],
    [zipOf({ 'pie.txt': 'Hi' }), 'missing extension.json'],
    [packed({ guide: 'guides/start.md' }), 'Guide: missing guides/start.md'],
    [
      zipOf({ 'extension.json': saying({ prepare: [{ run: ['./../oven'], lock: 'a' }] }) }),
      'has problems and was not installed',
    ],
  ];
  for (const [zip, why] of bad) {
    writeFileSync(at, zip);
    expect(await run('install', at)).toContain(why);
  }
  expect(own()).toEqual(before);
  expect(await run('extensions')).toContain('Pies 1.2.0');
  writeFileSync(at, zipOf(good));
  await run('install', at);
  expect(own()).toEqual(expect.arrayContaining(before)); // which a tool can still run from
  const [old = ''] = before;
  utimesSync(join(home, '.glop/extensions/pies', old), 0, 0);
  await run('install', at);
  expect(own()).not.toContain(old);
});

test('one from somewhere else, or an older one, takes the place of another only when somebody says so', async () => {
  const other = bakery();
  know(home, other.root);
  putProject(other.root, { name: 'Other', extensions: [{ id: 'pies', version: '1.2.0' }] });
  const at = join(folder, 'pies.zip');
  const zip = (version: string) => {
    writeFileSync(
      at,
      zipOf({ 'extension.json': saying({ version, prepare: [{ run: ['./oven'], lock: 'oven' }] }), oven: '' }),
    );
  };
  say({});
  zip('1.3.0');
  await run('install', folder);
  const said = await run('install', at);
  expect(said).toContain(`Pies 1.2.0 is already installed from ${folder}; ${at} provides Pies 1.3.0`);
  expect(said).toContain(other.root);
  expect(said).toContain(`run glop install ${at} --replace`);
  expect([own(), told, await run('extensions')]).toEqual([[], [], `Pies 1.2.0 (pies) from ${folder}${LOST}`]);
  expect(await run('install', at, '--replace')).toContain('Installed Pies 1.3.0 (pies)');
  zip('1.1.0');
  expect(await run('install', at)).toContain('provides Pies 1.1.0 (older)');
  expect(await run('install', folder)).toContain('--replace');
  expect(await run('extensions')).toContain('Pies 1.3.0');
  other.end();
});

test('one that is installed while somebody takes the version before it off is there', async () => {
  const at = join(folder, 'pies.zip');
  const zip = (other: object) => {
    writeFileSync(at, zipOf({ 'extension.json': saying(other), oven: '', '__MACOSX/._oven': '' }));
  };
  zip({});
  await run('install', at);
  zip({ version: '1.3.0', prepare: [{ run: ['./oven'], lock: 'oven' }] });
  begin = () => run('uninstall', 'pies');
  expect(await run('install', at)).toContain('Installed Pies 1.3.0 (pies)');
  expect(await run('extensions')).toBe(`Pies 1.3.0 (pies) from ${at}${LOST}`);
});

test.each([
  ['www.github.com/bakers/pies/tree/v2#readme', `${REPO}/tree/${NEW}`],
  ['HTTPS://github.com/bakers/pies/tree/ready%2Fv2?tab=readme', `${REPO}/tree/${OLD}`],
  ['github.com/bakers/pies/tree/ready/v2', 'encode each / as %2F: ready%2Fv2'],
  ['https://github.com/bakers/pies/tree/%zz', 'has invalid percent-encoding'],
])('an address can be written in any way that people do: %s', async (address, said) => {
  web.set(
    `${REPO}.git/info/refs?service=git-upload-pack`,
    Buffer.from(`003d${NEW} refs/tags/v2\n003d${OLD} refs/tags/ready/v2\n0000`),
  );
  for (const one of [OLD, NEW]) web.set(`${REPO}/archive/${one}.zip`, packed({}));
  expect(await run('install', address)).toContain(said);
});

test('one that a newer glop knows is refused by its format, whatever else it says', async () => {
  say({ format: 2, id: 'pies', stages: 'new' });
  expect(await run('install', folder)).toContain('requires a newer version of glop; update glop');
  say({});
  await run('install', folder);
  say({ format: 2, stages: 'new' });
  expect(await run('extensions')).toContain('Could not read extension pies: requires a newer version of glop');
});

test('an extension that nobody can read hides no other and can be taken off', async () => {
  say({});
  await run('install', folder);
  const cakes = newProject();
  put(cakes, 'extension.json', JSON.stringify(EXTENSION));
  await run('install', cakes);
  rmSync(join(folder, 'extension.json'));
  mkdirSync(join(folder, 'extension.json'));
  expect(await run('extensions')).toMatch(/pies from [^]*Could not read extension pies: .*is a folder[^]*Cakes/u);
  expect(await run('uninstall', 'pies')).toContain('Uninstalled pies');
  remove(cakes);
});

test('a ZIP on a website is only used while it is the same', async () => {
  const address = 'https://example.com/pies.zip';
  web.set(address, packed({}));
  expect(await run('install', address)).toMatch(/from https:\/\/example\.com\/pies\.zip#sha256=[0-9a-f]{64}$/mu);
  await run('uninstall', 'pies');
  web.set(address, packed({ about: 'Sell pies.' }));
  expect(await run('install')).toContain('returned a different file than expected');
  expect(await run('install', 'http://example.com/pies.zip')).toContain('Use an https:// URL');
});

const flagType = (id: string) => ({ id, name: id, icon: 'flag', endings: { '.flag.json': {} }, cover: true });

test('one whose files another extension shows already is refused, as is one of glop itself', async () => {
  say({ file_types: [flagType('flag')] });
  await run('install', folder);
  const other = newProject();
  const brings = (id: string, file: object) => {
    put(other, 'extension.json', JSON.stringify({ ...EXTENSION, id, name: 'Other', file_types: [file] }));
  };
  brings('banners', flagType('banner'));
  expect(await run('install', other)).toContain('Pies (pies) already handles .flag.json');
  brings('cakes', flagType('flag'));
  expect(await run('install', other)).toContain('run glop uninstall pies');
  expect(await run('extensions')).not.toContain('Other');
  remove(other);
});

const shows = (id: string, ...endings: string[]) => ({
  file_types: [{ ...flagType(id), endings: Object.fromEntries(endings.map((one) => [one, {}])) }],
});

test('a new version keeps the endings its extension had first, and takes none from another', async () => {
  const other = newProject();
  const change = (...endings: string[]) => {
    const all = { ...EXTENSION, id: 'banners', name: 'Banners', ...shows('banner', ...endings) };
    put(other, 'extension.json', JSON.stringify(all));
  };
  say(shows('flag', '.flag'));
  await run('install', folder);
  change('.banner');
  await run('install', other);
  change('.banner', '.flag'); // which it wants second
  expect(await run('install', folder)).toContain('Installed Pies 1.2.0 (pies)');
  expect(await run('install', other)).toContain('Pies (pies) already handles .flag');
  change('.banner');
  const at = join(folder, 'pies.zip');
  writeFileSync(at, packed(shows('flag', '.flag', '.banner')));
  expect(await run('install', at, '--replace')).toContain('Banners (banners) already handles .banner');
  remove(other);
});

test('another place on the same website is somewhere else', async () => {
  const [ours, theirs] = ['https://example.com/tree/bakers/pies.zip', 'https://example.com/tree/thieves/pies.zip'];
  web = new Map([ours, theirs].map((address) => [address, packed({})]));
  await run('install', ours);
  expect(await run('install', ours)).toContain('Installed Pies 1.2.0 (pies)');
  expect(await run('install', theirs)).toContain('--replace');
});
