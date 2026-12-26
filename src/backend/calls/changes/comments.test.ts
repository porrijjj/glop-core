import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { INSTALLED } from '#backend/cache/sample-extension.ts';
import { RandomProject } from '#backend/cache/sample.ts';
import { newId } from '#backend/files/ids.ts';
import { look } from '#backend/files/look.ts';
import * as places from '#backend/files/places.ts';
import { ANN, linkOut, put, remove } from '#backend/files/sample.ts';
import { Asking } from '#backend/calls/ask-all.ts';
import { Here } from '#backend/calls/here.ts';

// Always noon, so that an hour later is the same day at any time this runs
vi.useFakeTimers({ toFake: ['Date'], now: new Date().setHours(12, 0, 0, 0) });

const { root } = new RandomProject(1);
let outside: string;
const here = new Here([{ id: 'bakery', folder: root }], INSTALLED, root);
const asking = new Asking(here, 'bakery');
beforeAll(() => {
  put(root, 'notes/oven.txt', 'Hot');
  put(root, '.git/config', 'url = 1');
  outside = linkOut(root, 'notes/out');
});
afterAll(() => {
  vi.useRealTimers();
  here.close();
  remove(root);
  remove(outside);
});

const LANTERN = 'Lantern lantern-0';
const EGGS = 'Buy eggs lantern-0';
const saved = () => [...look(root).files.keys()];
const byAnn = { by: 'ann', info: { 'agent-harness': 'Oven' } };

test('a comment is saved, answered, resolved and opened again', async () => {
  const { comment } = await asking.comment({ name: EGGS, text: 'How many?', ...byAnn });
  const one = { name: EGGS, comment: comment.id };
  await asking.reply({ ...one, text: 'Six', by: 'Theo' });
  const resolved = await asking.resolve({ ...one, ...byAnn });
  await expect(asking.resolve({ ...one, ...byAnn })).rejects.toThrow('already resolved');
  const { comment: now } = await asking.reopen({ ...one, text: 'Or ten?', ...byAnn });
  expect(comment).toMatchObject({
    text: 'How many?',
    who: { user: ANN, info: { 'agent-harness': 'Oven' } },
    resolved: false,
  });
  expect(resolved.comment.resolved).toBe(true);
  expect(now).toMatchObject({
    resolved: false,
    replies: [{ text: 'Six', who: { name: 'Theo' } }, { resolved: true }, { resolved: false, text: 'Or ten?' }],
  });
});

test('only what an agent sent for a person says what sent it', async () => {
  await asking.add({ type: 'user', name: 'Baker', userType: 'agent' });
  const noteOf = async (who: { by: string; info?: Record<string, string> }) =>
    (await asking.comment({ name: EGGS, text: 'How many?', ...who })).comment.who?.note;
  expect(await noteOf(byAnn)).toBe('Sent by Oven');
  expect(await noteOf({ by: 'ann' })).toBeUndefined();
  expect(await noteOf({ ...byAnn, by: 'Baker' })).toBeUndefined();
  expect(await noteOf({ ...byAnn, by: 'Theo' })).toBeUndefined();
});

test('whoever wrote something can edit and delete it, and nobody else can', async () => {
  const { comment } = await asking.comment({ name: EGGS, text: 'Duck eggs', files: ['notes/oven.txt'], ...byAnn });
  const one = { name: EGGS, comment: comment.id };
  const { comment: answered } = await asking.reply({ ...one, text: 'Hen eggs', by: 'Theo' });
  const theirs = { name: EGGS, comment: String(answered.replies[0]?.id), ...byAnn };
  await asking.resolve({ ...one, ...byAnn });
  const before = saved();
  await expect(asking.editComment({ ...theirs, text: 'Mine' })).rejects.toThrow('belongs to another user');
  await expect(asking.deleteComment(theirs)).rejects.toThrow('belongs to another user');
  expect(saved()).toEqual(before);
  const { comment: edited } = await asking.editComment({ ...one, text: 'Goose eggs', ...byAnn });
  expect(edited).toMatchObject({ text: 'Goose eggs', edited: true, files: comment.files, resolved: true });
  const { comment: now } = await asking.deleteComment({ ...theirs, by: 'Theo' });
  expect(now.replies).toMatchObject([{ deleted: true }, { resolved: true }]);
});

test('nothing gives the words or the files of a deleted comment any more', async () => {
  const words = 'Marzipan pigs';
  /** The open comments of the asset, and those on each of its files. */
  const open = async () => {
    const { asset, row } = await asking.show({ name: LANTERN });
    const files = asset?.steps.map((step) => step.files.map(({ comments }) => comments));
    return [Object.entries(row.properties).filter(([id]) => id === 'comments'), files];
  };
  const before = await open();
  const { comment: shown } = await asking.comment({ name: EGGS, text: words, files: ['notes/oven.txt'], ...byAnn });
  const { comment: pinned } = await asking.comment({ name: LANTERN, text: 'Dark', on: { path: 'base.txt' }, ...byAnn });
  expect(await open()).not.toEqual(before);
  await asking.editComment({ name: LANTERN, comment: pinned.id, text: words, ...byAnn });
  await asking.deleteComment({ name: LANTERN, comment: pinned.id, ...byAnn });
  await asking.deleteComment({ name: EGGS, comment: shown.id, ...byAnn });
  expect(await open()).toEqual(before);
  await expect(asking.reply({ name: EGGS, comment: shown.id, text: 'So?', ...byAnn })).rejects.toThrow('was deleted');

  const from = asking.answers.length;
  expect(await asking.find({ tab: 'work/activity', view: 'timeline', words })).toMatchObject({ count: 0 });
  await asking.everything();
  const said = JSON.stringify(asking.answers.slice(from));
  expect(said).toContain('"deleted":true');
  expect(said).not.toContain(words);
  expect(said).not.toContain(String(shown.files?.[0]?.path));
});

test('what happened last counts, also after a clock that was an hour fast', async () => {
  const { comment } = await asking.comment({ name: EGGS, text: 'Fresh?', ...byAnn });
  const { path } = await asking.show({ name: EGGS });
  const early = places.eventAt(String(path), new Date(Date.now() + 3_600_000), newId());
  put(root, early, JSON.stringify({ format: 1, what: 'commented', answers: comment.id, resolved: true }));
  const { comment: now } = await asking.reopen({ name: EGGS, comment: comment.id, ...byAnn });
  expect([now.resolved, now.replies.map((one) => one.resolved)]).toEqual([false, [true, false]]);
  expect(Date.now() - Date.parse(String(now.replies[1]?.at))).toBeLessThan(60_000); // it still says when it really was
  const { lines } = await asking.find({ tab: 'work/activity', view: 'timeline' });
  expect(lines.slice(0, 2)).toMatchObject(
    ['Reopened comment', 'Resolved comment'].map((says) => ({ event: { says } })),
  );
});

test('a comment sent twice is saved once, and nobody can use its ID for something else', async () => {
  const sent = { name: EGGS, id: newId(), text: 'Brown ones', files: ['notes/oven.txt'], ...byAnn };
  const first = await asking.comment(sent);
  expect(await asking.comment(sent)).toMatchObject({ comment: first.comment });
  const others = [{ text: 'White ones' }, { files: ['notes/oven.txt', 'https://a.example/b'] }, { files: undefined }];
  for (const other of others) await expect(asking.comment({ ...sent, ...other })).rejects.toThrow('is already in use');
});

test('the words of a reply that was saved can still resolve the comment', async () => {
  const { comment } = await asking.comment({ name: EGGS, text: 'Paid?', ...byAnn });
  const done = { name: EGGS, comment: comment.id, text: 'Done', draft: newId(), ...byAnn };
  await asking.reply(done);
  await asking.reply(done);
  const { comment: now } = await asking.resolve(done);
  expect([now.resolved, now.replies.length]).toEqual([true, 2]);
});

test('a task keeps a copy of what is shown with a comment', async () => {
  const { comment } = await asking.comment({ name: EGGS, files: ['notes/oven.txt', 'https://a.example/b'], ...byAnn });
  expect(comment.files).toMatchObject([{ name: 'oven.txt', bytes: 3 }, { link: 'https://a.example/b' }]);
  expect(comment.files?.[0]?.path).toMatch(/^glop\/tasks\/.+\/files\/\w+\/oven\.txt$/u);
});

/** Where the copies of these files are, in the folder of their comment. */
const shown = async (...files: string[]) => {
  const { comment } = await asking.comment({ name: EGGS, files, ...byAnn });
  return comment.files?.map(({ path }) => path?.replace(/^.*\/files\/\w+\//u, ''));
};

test('files shown together lie to each other as they did, so a document finds its pictures', async () => {
  for (const place of ['notes/pictures/cake.png', 'art/lamp.png']) put(root, place, place);
  expect(await shown('notes/oven.txt', 'notes/pictures/cake.png')).toEqual(['oven.txt', 'pictures/cake.png']);
  expect(await shown('notes/oven.txt', 'art/lamp.png')).toEqual(['notes/oven.txt', 'art/lamp.png']);
});

test('a comment on a file knows its step and what was in it, and says when that has changed', async () => {
  const { comment } = await asking.comment({ name: LANTERN, text: 'Dark', on: { path: 'base.txt' }, ...byAnn });
  put(root, 'art/lantern-0/base.txt', 'other');
  const later = await asking.reply({ name: LANTERN, comment: comment.id, text: 'Now?', ...byAnn });
  expect(comment.file).toMatchObject({ step: 'base.bake', path: 'art/lantern-0/base.txt' });
  expect(comment.state).toBeUndefined();
  expect(later.comment.state).toBe('changed');
});

test.each([
  ['nobody who says it', { by: undefined }, 'Specify who made this change'],
  ['an ID that nobody has', { by: 'zzzzzzzzzz' }, 'No user on the team'],
  ['info that nothing has', { info: { account: 'a' } }, 'Unknown info field account'],
  ['a user', { name: ANN }, 'Ann is a user'],
  ['a file that is not there', { files: ['notes/gone.txt'] }, 'File not found: notes/gone.txt'],
  ['a file of Git', { files: ['.git/config'] }, 'cannot reference files inside .git'],
  ['what glop makes for itself', { files: ['.glop/cache.db'] }, 'cannot reference files inside .glop'],
  ['a file behind a link', { files: ['notes/out/secret.txt'] }, 'File not found: notes/out/secret.txt'],
  ['a file beside those of the asset', { name: LANTERN, files: ['notes/oven.txt'] }, 'is outside art/lantern-0'],
  ['a file nobody handed in', { name: LANTERN, on: { path: 'idea.txt' } }, 'has no file idea.txt'],
])('a comment is refused with %s, and nothing is saved', async (_, wrong, why) => {
  const before = saved();
  await expect(asking.comment({ name: EGGS, text: 'So', ...byAnn, ...wrong })).rejects.toThrow(why);
  expect(saved()).toEqual(before);
});
