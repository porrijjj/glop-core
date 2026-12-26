/** The made-up project has to stay whole, since tests, pictures and Look dev take what they show from it. */
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Asking } from '#backend/calls/ask-all.ts';
import { Here } from '#backend/calls/here.ts';
import { wrongFiles } from '#backend/extensions/file-types.ts';
import { put, putProject } from '#backend/files/sample.ts';
import { copyExample, EXAMPLE } from './example.ts';
import { own } from './own.ts';

const folder = EXAMPLE;
const { root, home, extensions, finds, remove } = copyExample();
const here = new Here([{ id: 'game', folder: root }], finds, home);
const asking = new Asking(here, 'game');
beforeAll(async () => {
  await here.look('game');
});
afterAll(() => {
  here.close();
  remove();
});

/** The names of its assets with a problem, its statuses, how many forks it has and the types of its files. */
async function shownIn() {
  const { lines } = await asking.find({ tab: 'overview/assets', take: 200 });
  const rows = lines.flatMap((line) => ('row' in line ? [line.row] : []));
  const files: { readonly type: string | null }[] = [];
  for (const { id } of rows) {
    const { asset } = await asking.show({ name: id });
    for (const step of asset?.steps ?? []) files.push(...step.files, ...step.attachments);
  }
  return {
    wrong: rows.filter(({ problems }) => problems !== undefined).map(({ name }) => name),
    statuses: new Set(rows.map(({ status }) => status)),
    forks: rows.filter(({ fork }) => fork !== undefined).length,
    types: new Set(files.map(({ type }) => type)),
  };
}

test('only one asset in the example is wrong, and it has every status and type of file', async () => {
  expect(extensions.map(({ why, problems }) => ({ why, problems }))).toEqual(extensions.map(() => ({ problems: [] })));
  expect([...wrongFiles(home, own).values()].flat()).toEqual([]);
  expect((await asking.everything()).wrong).toEqual([]);
  expect(await shownIn()).toEqual({
    wrong: ['Old barrel'],
    statuses: new Set(['to-do', 'in-progress', 'in-review', 'needs changes', 'done', 'canceled', 'invalid']),
    forks: 2,
    types: new Set([...own.flatMap(({ fileTypes }) => fileTypes.map(({ id }) => id)), null]), // the last one is a link
  });
});

/** What glop knows about the files of a task. */
async function filesOf(name: string) {
  const { files = [] } = await asking.show({ name });
  return files.map(({ type, width, more }) => ({ type, width, more }));
}

test('a type of file that an extension brings from its folder is measured like any other', async () => {
  const more = { stripes: ['#1f3a5f', '#f3efe4', '#b8452f'] };
  await expect
    .poll(() => filesOf('Place lanterns along the pier'), { timeout: 15_000 }) // it is measured beside everything else
    .toContainEqual({ type: 'flags/flag', width: 960, more });
});

test('a section of an extension stands among those of glop, and only says which records have it', async () => {
  const { sections } = await asking.project();
  expect(sections.slice(0, 4)).toMatchObject([
    { id: 'problems' },
    { id: 'description' },
    { id: 'flags/signals', types: ['task'], properties: ['priority'], drawn: { by: 'flags' } },
    { id: 'open-work' },
  ]);
});

test('a view of an extension stands in the tab that names it, where it wants to, and the next one is there once it is gone', async () => {
  const release = async () => {
    const { pages, notices } = await asking.project();
    const tabs = pages.flatMap((page) => page.tabs);
    const named = tabs.filter(({ views }) => views.includes('flags/pennants')).map(({ id }) => id);
    return { ...tabs.find(({ id }) => id === 'release'), named, notices };
  };
  const pages = readFileSync(join(root, 'glop/pages.json'), 'utf8');
  put(root, 'glop/pages.json', pages.replace(/(?<="release"[^[]*\[\s*)"board"/u, '"flags/pennants", "board"'));
  await here.look('game');
  const views = ['list', 'grid', 'flags/pennants', 'table', 'board'];
  expect(await release()).toMatchObject({ views, first: 'flags/pennants', named: ['release'], notices: [] });
  expect((await asking.find({ tab: 'tasks/release' })).uses.group).toBe('status');

  putProject(root, { name: 'Saltport' });
  await here.look('game');
  const { notices, ...tab } = await release();
  expect(tab).toMatchObject({ views: ['list', 'grid', 'table', 'board'], first: 'board', named: [] });
  expect(notices.join('\n')).toContain('Tab Release uses view flags/pennants, which is not available here');
});

const TEXTS = new Set(['', '.css', '.html', '.json', '.md', '.py', '.ts', '.tsx', '.txt']);
/** The path of a file, and what it says when it is a text. */
function said(place: string): string {
  const path = relative(folder, place);
  return TEXTS.has(extname(place)) ? `${path}: ${readFileSync(place, 'utf8')}` : path;
}

test('no word in it belongs to an area', () => {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((one) => one.isFile());
  const all = files.map(({ parentPath, name }) => said(join(parentPath, name)));
  // The model of an agent is glop's own word
  const wrong = all.filter((text) => /mesh|(?<!agent-)model|music|audio|vfx|texture|rigging/iu.test(text));
  expect(wrong.map((text) => text.slice(0, 200))).toEqual([]);
});
