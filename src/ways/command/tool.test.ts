import { createHash } from 'node:crypto';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { bakery, EXTENSION, INSTALLED, newProject, putProject, remove, zipOf } from '#backend/calls/sample.ts';
import { command } from '#ways/command.ts';

const KNIFE = 'https://example.com/knife.zip';
const zip = zipOf({ 'bin/knife': 'Sharp.' });
const packed = { get: KNIFE, sha256: createHash('sha256').update(zip).digest('hex'), file: 'bin/knife' };
const systems = ['windows', 'mac', 'linux'].flatMap((system) => [`${system}-x64`, `${system}-arm64`]);
const PIES = {
  ...EXTENSION,
  id: 'pies',
  name: 'Pies',
  tools: [
    {
      id: 'slice',
      name: 'Slice',
      use: 'Cuts a pie.',
      stages: ['bake'],
      args: 'PIE',
      run: ['knife', 'cut', '--on', './board.txt'],
    },
  ],
  prepare: [{ run: ['knife', 'sharpen'], lock: 'knife.lock' }],
  programs: { knife: { version: '2.0.0', ...Object.fromEntries(systems.map((system) => [system, packed])) } },
};

let project: ReturnType<typeof bakery>;
let [home, folder] = ['', ''];
/** What was started, each with the folder it ran in. */
let started: { words: string[]; folder: string }[] = [];
let web = new Map<string, Buffer>();
let code = 0;
let told: string[] = [];
beforeEach(() => {
  project = bakery();
  [home, folder] = [newProject(), newProject()];
  started = [];
  web = new Map([[KNIFE, zip]]);
  code = 0;
  writeFileSync(join(folder, 'extension.json'), JSON.stringify(PIES));
  writeFileSync(join(folder, 'knife.lock'), 'one');
});
afterEach(() => {
  project.end();
  [home, folder].forEach(remove);
});

const terminal = {
  env: {},
  input: () => '',
  tell: (line: string) => told.push(line),
  get: (address: string) => {
    const file = web.get(address);
    return file ? Promise.resolve(file) : Promise.reject(new Error(`${address} doesn't answer`));
  },
  run: (program: string, args: readonly string[], options: { folder: string }) => {
    started.push({ words: [basename(program), ...args], folder: options.folder });
    return Promise.resolve(code);
  },
  guides: '',
  own: [],
  programs: { page: '', start: () => {}, browse: () => Promise.resolve(false) },
};
const run = (...argv: string[]) => command(argv, { ...terminal, folder: project.root, home }, INSTALLED);
const commands = () => started.splice(0).map(({ words }) => words[1]);
const programs = () => {
  const all = join(home, '.glop/programs');
  return existsSync(all) ? readdirSync(all) : [];
};
const packedAs = (version: string, other: object = {}) =>
  zipOf({ 'extension.json': JSON.stringify({ ...PIES, version, ...other }), 'knife.lock': version });

test('a tool runs where somebody is, with all they typed as it is, and is prepared again only when its lock file changes', async () => {
  await run('install', folder);
  web.clear(); // it is here now
  expect(commands()).toEqual(['sharpen']);
  [code, told] = [3, []];
  expect(await run('tool', 'slice', './board.txt', '--help')).toEqual({ isFine: false, code: 3, text: '' });
  expect(told).toEqual([]); // it said by itself what it found
  expect(started).toEqual([
    {
      words: ['knife', 'cut', '--on', expect.stringMatching(/[\\/]board\.txt$/u), './board.txt', '--help'],
      folder: project.root,
    },
  ]);
  code = 0;
  writeFileSync(join(folder, 'knife.lock'), 'two');
  started = [];
  await Promise.all([run('tool', 'pies/slice'), run('tool', 'slice')]);
  expect(commands()).toEqual(['sharpen', 'cut', 'cut']);
  const { prepare: _, ...without } = PIES;
  writeFileSync(join(folder, 'extension.json'), JSON.stringify(without));
  told = [];
  await run('tool', 'slice');
  await run('tool', 'slice');
  expect([commands(), told]).toEqual([['cut', 'cut'], []]);
});

test('a tool gets no file that Git LFS has not downloaded', async () => {
  await run('install', folder);
  const pointer = `version https://git-lfs.github.com/spec/v1\noid sha256:${packed.sha256}\nsize 9\n`;
  writeFileSync(join(project.root, 'pie.txt'), pointer);
  const { text } = await run('tool', 'slice', 'Cut it. '.repeat(9999), '.', 'pie.txt');
  expect(text).toBe('pie.txt has not been downloaded from Git LFS yet. Run git lfs pull first');
  expect(commands()).toEqual(['sharpen']);
});

test('while somebody works on an extension, only a tool that is wrong does not run', async () => {
  const [slice] = PIES.tools;
  const steal = { ...slice, id: 'steal', name: 'Steal', run: ['./../oven/steal'] };
  const { prepare: _, ...without } = PIES;
  writeFileSync(join(folder, 'extension.json'), JSON.stringify({ ...without, tools: [slice, steal] }));
  expect((await run('install', folder)).text).toContain('use a relative path inside the extension folder');
  expect((await run('tool', 'steal')).text).toMatch(/^Steal cannot run until this is fixed in .*\n\.\/\.\./u);
  expect(started).toEqual([]);
  await run('tool', 'slice');
  expect(commands()).toEqual(['cut']);
});

test('nothing of a program is used when it is another one than the extension says', async () => {
  web.set(KNIFE, zipOf({ 'bin/knife': 'Blunt.' }));
  const at = join(folder, 'pies.zip');
  writeFileSync(at, packedAs('1.0.0'));
  expect((await run('install', at)).text).toMatch(
    /Installed Pies 1\.0\.0 \(pies\)[^]*tools can't run yet.* did not match the expected knife/u,
  );
  expect((await run('tool', 'slice')).text).toContain('did not match the expected knife');
  expect([programs(), started]).toEqual([[], []]);
  web.set(KNIFE, zip);
  await run('tool', 'slice');
  expect(commands()).toEqual(['sharpen', 'cut']);
});

test('an extension that can be used stays when the tools of the next one can not be prepared', async () => {
  const at = join(folder, 'pies.zip');
  writeFileSync(at, packedAs('1.0.0'));
  await run('install', at);
  writeFileSync(at, packedAs('1.1.0'));
  code = 1;
  expect((await run('install', at)).text).toContain('The previous version was kept');
  expect((await run('extensions')).text).toContain('Pies 1.0.0');
});

test('a tool that a project brings is never started', async () => {
  writeFileSync(join(project.root, 'extension.json'), JSON.stringify(PIES));
  writeFileSync(join(project.root, 'knife.lock'), 'one');
  putProject(project.root, { extensions: [{ id: 'pies', version: '1.0.0', from: KNIFE }] });
  expect((await run('tool', 'slice')).text).toContain('slice is not a tool. No tools are installed');
  await run('project');
  expect([programs(), started]).toEqual([[], []]);
});
