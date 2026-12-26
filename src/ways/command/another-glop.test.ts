import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, expect, onTestFinished, test } from 'vitest';
import { Here } from '#backend/calls/here.ts';
import { bakery, INSTALLED, newProject, putProject, remove } from '#backend/calls/sample.ts';
import { command } from '#ways/command.ts';

const { root, end } = bakery();
afterAll(end);
const programs = { page: '', start: () => {}, browse: () => Promise.resolve(false) };
const terminal = {
  home: root,
  env: { GLOP_BY: 'Ann' },
  input: () => '',
  tell: () => {},
  get: () => Promise.reject(new Error('Nothing here needs the internet')),
  run: () => Promise.reject(new Error('Nothing here starts a program')),
  programs,
  guides: '',
  own: [],
};

test.each([
  ['"edition": 0', 'was saved with an older version of glop'],
  ['"glop": "0.0.0"', 'was saved with an older version of glop'],
  ['"edition": 2', 'requires a newer version of glop. Update glop'],
])('nothing is ever written in a project that says %s, and the others work', async (says, why) => {
  const folder = newProject();
  putProject(folder, { name: 'Other' });
  const file = join(folder, 'glop/project.json');
  const before = readFileSync(file, 'utf8').replace('"edition": 1', says);
  writeFileSync(file, before);
  const both = [
    { id: 'other', folder },
    { id: 'bakery', folder: root },
  ];
  const here = new Here(both, INSTALLED, root);
  onTestFinished(() => {
    here.close();
    remove(folder);
  });
  const run = async (...argv: string[]) => (await command(argv, { ...terminal, folder }, INSTALLED)).text;
  expect(await run('project')).toContain(why);
  expect(await run('add', 'task', 'Buy plums', '--requested-by', 'Ann')).toContain(why);
  expect(await run('install', 'cakes')).toContain(why);
  expect(await run('init')).toContain('already exists');
  await expect(here.look('other')).rejects.toThrow(why);
  expect(here.all().map(({ name }) => name)).toEqual(['Other', 'Bakery']);
  expect(await here.ask('bakery', ({ setup }) => setup.name)).toBe('Bakery');
  expect(readdirSync(folder, { recursive: true })).toEqual(['glop', join('glop', 'project.json')]);
  expect(readFileSync(file, 'utf8')).toBe(before);
});
