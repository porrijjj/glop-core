import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest';
import { INSTALLED } from '#backend/cache/sample-extension.ts';
import { RandomProject } from '#backend/cache/sample.ts';
import { extensionsIn, finding } from './installed.ts';
import * as formats from '#backend/files/formats.ts';
import { fill, put, remove, taskNamed, putProject } from '#backend/files/sample.ts';
import { Asking } from './ask-all.ts';
import { Here } from './here.ts';
import { does } from './list.ts';

const made = new RandomProject(1);
const { root } = made;
const here = new Here([{ id: 'bakery', folder: root }], INSTALLED, root);
beforeAll(() => {
  put(root, '.env', 'KEY=1');
  put(root, '.git/config', 'url = 1');
});
afterAll(() => {
  here.close();
  remove(root);
});

test('every answer is as its definition says, whatever happens to the project', async () => {
  const asking = new Asking(here, 'bakery');
  for (let round = 0; round < 25; round += 1) {
    for (let change = 0; change < 3; change += 1) made.change();
    await here.look('bakery');
    const { records, wrong } = await asking.everything();
    expect(records).toBeGreaterThan(2);
    expect(wrong).toEqual([]);
  }
  expect(asking.read).toStrictEqual(asking.answers);
}, 30_000);

test.each(['.env', '.git/config', 'glop/project.json', 'art'])(
  'nobody gets a file that no record lists: %s',
  async (path) => {
    await expect(new Asking(here, 'bakery').file({ path })).rejects.toThrow(`No record lists ${path}`);
  },
);

test.each(['art/../.env', '/etc/passwd', 'C:/a.txt'])('nobody gets a file outside the project: %s', async (path) => {
  await expect(new Asking(here, 'bakery').file({ path })).rejects.toThrow('use a project-relative path');
});

const isListed = (path: string) => formats.task.says.safeParse({ ...taskNamed('Eggs'), files: [{ path }] }).success;
test('nobody can list a file of Git', () => {
  const all = [
    '.git/config',
    'art/.GIT/config',
    '.git./config',
    'GIT~1/config',
    'art/.git',
    '.gitignore',
    'art/git/a.txt',
  ];
  expect(all.filter(isListed)).toEqual(['.gitignore', 'art/git/a.txt']);
});

test('a filter, a group or a sort that is gone is as if nobody had chosen it', async () => {
  const chosen = { filters: { gone: ['a'] }, group: 'gone', sort: 'gone', down: false };
  const { uses, starts } = await new Asking(here, 'bakery').find({ tab: 'work/open', ...chosen });
  expect(uses).toEqual(starts);
});

const numberOf = (version: string) => Number(version.split('.')[1]);
test('whoever watches hears of a change, and why nobody can look any more', async () => {
  const all = does.watch(here, {})[Symbol.asyncIterator]();
  const first = await all.next();
  made.change();
  const extensions = [{ id: 'cakes', version: '0.0.0' }];
  putProject(root, { name: 'Other', extensions });
  const now = await here.look('bakery');
  const second = await all.next();
  put(root, 'glop/project.json', JSON.stringify({ format: 9, edition: 900 }));
  await expect(here.look('bakery')).rejects.toThrow('requires a newer version of glop');
  const third = await all.next();
  await all.return?.();
  putProject(root, { name: 'Other', extensions });
  await here.look('bakery');
  expect(second.value).toEqual({ project: 'bakery', version: expect.any(String) as unknown });
  // What was measured meanwhile makes a newer one
  expect(second.value).toSatisfy(({ version }: { version: string }) => numberOf(version) >= numberOf(now));
  const why = expect.stringContaining('requires a newer version of glop') as unknown;
  expect(third.value).toEqual({ project: 'bakery', version: null, why });
  expect(first.value).not.toEqual(second.value);
});

test('a list says at once which file stands for a record, and after a while what its type measured', async () => {
  const files = [{ path: 'files/plan.pdf' }, { path: 'files/gone.txt' }, { path: 'files/dough.txt', name: 'Dough' }];
  const { place } = fill(root, (all) =>
    all.record('tasks', { ...taskNamed('Knead'), files }, { what: 'created', to: 'to-do' }),
  );
  put(root, `${place}/files/plan.pdf`, 'plan');
  put(root, `${place}/files/dough.txt`, 'flour');
  await here.look('bakery');
  const asking = new Asking(here, 'bakery');
  const cover = async () => (await asking.show({ name: 'Knead' })).row.cover;
  expect(await cover()).toMatchObject({ name: 'Dough', type: 'cakes/recipe', preview: null });
  await expect.poll(cover).toMatchObject({ seconds: 'flour'.length });
  putProject(root, {});
  await here.look('bakery');
  expect(await cover()).toBeUndefined(); // since only the extensions that a project uses count
});

test('files whose type lacks one of its own stay listed, and a notice says why the page shows none of them', async () => {
  const { types, ...others } = INSTALLED();
  const missing = ['File type recipe: there is no page/recipe.js'];
  const lacking = types.map((type) => Object.assign({}, type, { page: 'page/recipe.js', missing }));
  const { root: own } = new RandomProject(2);
  const dough = { ...taskNamed('Knead'), files: [{ path: 'files/dough.txt' }] };
  const { place } = fill(own, (all) => all.record('tasks', dough, { what: 'created', to: 'to-do' }));
  put(own, `${place}/files/dough.txt`, 'flour');
  const other = new Here([{ id: 'bakery', folder: own }], () => ({ ...others, types: lacking }), own);
  await other.look('bakery');
  const asking = new Asking(other, 'bakery');
  const why = 'Extension cakes cannot display its files. File type recipe: there is no page/recipe.js';
  await expect.poll(async () => (await asking.project({})).notices).toContain(why);
  expect((await asking.project({})).fileTypes).toEqual([{ id: 'cakes/recipe', name: 'Recipe', icon: 'text' }]);
  expect((await asking.show({ name: 'Knead' })).row.cover).toMatchObject({ name: 'dough.txt', type: 'cakes/recipe' });
  other.close();
  remove(own);
});

const codeNeeding = () => ({ measure: () => ({ names: ['oven.txt'] }) });
test('the page draws a file once it is known what else that needs, and again when any of it changes', async () => {
  const { types, ...others } = INSTALLED();
  const needing = types.map((type) => Object.assign({}, type, { code: codeNeeding }));
  const { root: own } = new RandomProject(3);
  const dough = { ...taskNamed('Knead'), files: [{ path: 'files/dough.txt' }, { path: 'files/oven.txt' }] };
  const { place } = fill(own, (all) => all.record('tasks', dough, { what: 'created', to: 'to-do' }));
  put(own, `${place}/files/dough.txt`, 'flour');
  put(own, `${place}/files/oven.txt`, 'hot');
  const other = new Here([{ id: 'bakery', folder: own }], () => ({ ...others, types: needing }), own);
  onTestFinished(() => {
    other.close();
    remove(own);
  });
  await other.look('bakery');
  const asking = new Asking(other, 'bakery');
  const cover = async () => (await asking.show({ name: 'Knead' })).row.cover;
  const first = await cover();
  expect([first?.name, first?.needs, first?.previewAt]).toEqual(['dough.txt', undefined, undefined]);
  await expect.poll(cover).toMatchObject({ needs: { 'oven.txt': expect.any(String) as unknown } });
  const hot = await cover();
  put(own, `${place}/files/oven.txt`, 'cold');
  await other.look('bakery');
  const cold = await cover();
  expect(cold?.mark).toBe(hot?.mark);
  expect(cold?.previewAt).not.toBe(hot?.previewAt);
});

test('a document finds the files it shows by the paths written there, as far as a record lists them', async () => {
  const names = ['notes.md', 'pictures/dark dough.png', 'plan.md', 'secret.png'];
  const files = names.slice(0, 3).map((name) => ({ path: `files/${name}` }));
  const { place } = fill(root, (all) =>
    all.record('tasks', { ...taskNamed('Write it down'), files }, { what: 'created', to: 'to-do' }),
  );
  for (const name of names) put(root, `${place}/files/${name}`, 'something');
  const picture = 'pictures/dark%20dough.png';
  const text = `![Dough](${picture}) ![](secret.png) ![](../../../.env) [the plan](plan.md#today) [a site](https://example.com)`;
  put(root, `${place}/files/notes.md`, text);
  const { types } = finding(root, extensionsIn(`${import.meta.dirname}/../../../extensions`))();
  const own = new Here([{ id: 'bakery', folder: root }], () => ({ ...INSTALLED(), types }), root);
  try {
    await own.look('bakery');
    const asking = new Asking(own, 'bakery');
    const document = async () => (await asking.file({ path: `${place}/files/notes.md` })).file;
    await expect.poll(async () => (await document()).leads).toEqual({ 'plan.md#today': `${place}/files/plan.md` });
    const { shows = {} } = await document();
    expect(Object.entries(shows).map(([path, { name }]) => [path, name])).toEqual([[picture, 'dark dough.png']]);
  } finally {
    own.close();
  }
});
