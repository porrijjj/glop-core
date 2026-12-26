import { afterAll, beforeAll, expect, test } from 'vitest';
import { newId } from '#backend/files/ids.ts';
import { look } from '#backend/files/look.ts';
import { ANN, put } from '#backend/files/sample.ts';
import { bakery } from '#backend/calls/sample.ts';

const { root, asking, end } = bakery();
const choices = [
  { id: 'high', name: 'High' },
  { id: 'low', name: 'Low' },
];
beforeAll(() => {
  const properties = [
    { id: 'priority', name: 'Priority', types: ['epic', 'task'], kind: 'choice', choices },
    { id: 'eggs', name: 'Eggs', types: ['task'], kind: 'number' },
  ];
  put(root, 'glop/properties.json', JSON.stringify({ format: 1, properties }));
  put(root, 'notes/oven.txt', 'Hot');
});
afterAll(end);

const LANTERN = 'Lantern lantern-0';
const EGGS = 'Buy eggs lantern-0';
const MILK = 'Buy milk lantern-0';
const by = { by: 'ann' };
const saved = () => [...look(root).files.keys()];
const labels = async (name: string) => {
  const { row, asset, sections, names } = await asking.show({ name });
  return JSON.stringify([row.properties, asset?.canceled, sections, names]);
};

test('an epic is added with its assets, and a task in it with all it says', async () => {
  const epic = await asking.add({ type: 'epic', name: 'Party', requestedBy: 'Theo', assets: [LANTERN], ...by });
  const task = await asking.add({
    type: 'task',
    name: 'Bake',
    description: 'All of them.',
    epics: ['party'],
    mentions: [LANTERN],
    properties: { priority: 'HIGH', Eggs: '6' },
    requestedBy: 'ann',
    assignee: 'Ann',
    status: 'doing',
    ...by,
  });
  expect(epic.row.name).toBe('Party');
  const shown = await labels(task.row.id);
  for (const one of ['Party', '["high"]', '"eggs":6', 'Ann', '"mentions"']) expect(shown).toContain(one);
  expect(await labels(LANTERN)).toContain(epic.row.id);
});

test('an asset is added with the stages of its type, in a folder that can be there already', async () => {
  put(root, 'art/tart/plan.txt', 'Round');
  const asset = { type: 'asset', name: 'Tart', assetType: 'cake', ...by };
  const { row } = await asking.add({ ...asset, folder: 'art/tart/', properties: { tags: 'small' } });
  const { asset: own } = await asking.show({ name: row.id });
  expect(own?.steps.map(({ id }) => id)).toEqual(['bake']); // the other one is optional
  expect(await labels('Tart')).toContain('small');
  await expect(asking.add({ ...asset, folder: 'art/tart' })).rejects.toThrow(
    'art/tart is already used by another asset',
  );
  for (const folder of ['art', 'art/tart/plans'])
    await expect(asking.add({ ...asset, folder })).rejects.toThrow('overlaps with another asset folder');
});

test('an agent joins the team, and can work on a task from then on', async () => {
  const joins = { type: 'user', name: 'Whisk', userType: 'agent', description: 'Beats eggs.', id: newId() };
  const { row } = await asking.add(joins);
  expect(await asking.add(joins)).toMatchObject({ row });
  expect((await asking.project()).users).toContainEqual(expect.objectContaining({ id: row.id, userType: 'agent' }));
  await asking.assign({ name: MILK, user: 'whisk' });
  expect(await labels(MILK)).toContain(row.id);
  await asking.assign({ name: MILK, user: null });
});

test('what is sent twice is added once, and nobody can use its ID for something else', async () => {
  const sent = { type: 'task', name: 'Wash up', requestedBy: 'Theo', id: newId() };
  const first = await asking.add(sent);
  expect(await asking.add(sent)).toEqual(first);
  await expect(asking.add({ ...sent, name: 'Dry up' })).rejects.toThrow('already has the ID');
});

test('a record is changed where something is said, and keeps the rest', async () => {
  await asking.set({ name: MILK, properties: { Priority: 'low', eggs: 2 }, branch: 'milk' });
  const { row } = await asking.set({ name: MILK, rename: 'Buy cream', properties: { Priority: null } });
  const shown = await labels(row.id);
  expect(row.name).toBe('Buy cream');
  expect(shown).toContain('milk');
  expect(shown).not.toContain('low');
  await asking.set({ name: LANTERN, properties: { tags: null } });
  expect(await labels(LANTERN)).not.toContain('small');
});

test('a task is moved and assigned, and nothing happens when it is there already', async () => {
  const [moved, assigned] = [
    { name: EGGS, status: 'done', ...by },
    { name: EGGS, user: 'ann', ...by },
  ];
  await asking.move(moved);
  await asking.assign(assigned);
  const before = saved();
  await asking.move(moved);
  await asking.assign(assigned);
  expect(saved()).toEqual(before);
  expect(await labels(EGGS)).toContain(ANN);
  await asking.assign({ name: EGGS, user: null });
  expect(await labels(EGGS)).not.toContain('"assignee"');
});

test('an asset is only canceled with a reason, and can go on', async () => {
  const canceled = { name: LANTERN, status: 'Canceled', ...by };
  await expect(asking.move(canceled)).rejects.toThrow('Provide a reason');
  await expect(asking.move({ ...canceled, status: 'done' })).rejects.toThrow('is computed from its files');
  await asking.move({ ...canceled, why: 'Too dark' });
  expect(await labels(LANTERN)).toContain('Too dark');
  await asking.resume({ name: LANTERN, ...by });
  expect(await labels(LANTERN)).not.toContain('Too dark');
  await expect(asking.resume({ name: LANTERN })).rejects.toThrow('is not canceled');
});

const task = { type: 'task', name: 'New', requestedBy: 'Theo' };
const user = { type: 'user', name: 'New', userType: 'agent' };
const cake = { type: 'asset', name: 'New', assetType: 'cake', folder: 'art/new' };
test.each([
  ['a task nobody asked for', { ...task, requestedBy: undefined }, 'Specify who requested New'],
  ['a task with a folder', { ...task, folder: 'art/new' }, 'Only assets can have'],
  ['a status that is not there', { ...task, status: 'gone' }, 'Use To do, Doing, Done'],
  ['a value that is not there', { ...task, properties: { priority: 'odd' } }, 'Use High, Low'],
  ['a text for a number', { ...task, properties: { eggs: 'some' } }, 'Eggs requires a number'],
  ['a pull request without its branch', { ...task, pullRequest: 'https://a.example/1' }, 'also requires a branch'],
  ['an epic that is an asset', { ...task, epics: [LANTERN] }, 'is not an epic'],
  ['an asset without a type', { ...cake, assetType: undefined }, 'Choose an asset type'],
  ['a type that is not there', { ...cake, assetType: 'pie' }, 'Use Cake'],
  ['an asset without a folder', { ...cake, folder: undefined }, 'Specify a folder'],
  ['the folder of the project', { ...cake, folder: './' }, 'not the project folder itself'],
  ['a folder of glop', { ...cake, folder: 'Glop/new' }, 'is ignored by glop'],
  ['a file as folder', { ...cake, folder: 'notes/oven.txt/new' }, 'is a file, not a folder'],
  ['a tag that is not there', { ...cake, properties: { tags: 'big' } }, 'Use Small'],
  ['a user who could be anything', { ...user, userType: undefined }, 'Specify whether New is a person or an agent'],
  ['a user who is on the team already', { ...user, name: 'ann' }, 'Ann is already on the team in Bakery'],
  ['a user with a status', { ...user, status: 'done' }, 'Users only accept'],
  ['a task that is an agent', { ...task, userType: 'agent' }, 'Only users have a user type'],
  ['an asset with an assignee', { ...cake, assignee: 'ann' }, 'cannot have an assignee'],
])('%s is refused, and nothing is saved', async (_, wrong, why) => {
  const before = saved();
  await expect(asking.add(wrong)).rejects.toThrow(why);
  expect(saved()).toEqual(before);
});
