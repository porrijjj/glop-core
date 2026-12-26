/** What happens to the assets of an extension when its file is wrong, or asks for more. */
import { afterEach, expect, test } from 'vitest';
import { EXTENSION, INSTALLED, installed } from '#backend/cache/sample-extension.ts';
import { broughtBy } from '#backend/extensions/brought.ts';
import { extensionsIn, finding } from '#backend/extensions/file-types.ts';
import { bakery } from '#backend/calls/sample.ts';
import { WORK } from '#backend/files/first-page.ts';
import { extensionIn } from '#backend/files/extension.ts';
import { put, putProject } from '#backend/files/sample.ts';

const CAKE = 'Lantern lantern-0';
const ASSETS = { filters: { type: ['asset'] } };
const TART = { type: 'asset', name: 'Tart', assetType: 'cake', folder: 'art/tart', by: 'ann' };
let end = () => {};
afterEach(() => {
  end();
});

/** A project on a computer whose extension says something else. */
function bakeryWith(other: object) {
  const extensions = [installed(other)];
  const { types } = INSTALLED();
  const made = bakery(() => ({ ...broughtBy(extensions, []), extensions, types }));
  ({ end } = made);
  return made;
}

test.each([
  [{ stages: [...EXTENSION.stages, { ...EXTENSION.stages[0], id: 'fry' }] }, 'Stage fry is not used by any type'],
  [{ tools: [{ ...EXTENSION.tools[0], run: ['oven'] }] }, 'programs: unknown program oven'],
])(
  'the assets of an extension with a mistake are shown, but nobody changes them before it is corrected: %j',
  async (other, wrong) => {
    const { asking } = bakeryWith(other);
    const why = `Cannot change assets of Cakes until this is fixed: ${wrong}`;
    expect((await asking.project()).notices.join('\n')).toContain(why);
    expect((await asking.show({ name: CAKE })).asset?.steps.length).toBeGreaterThan(0);
    await expect(asking.live({ name: CAKE, part: 'base', files: ['base.txt'] })).rejects.toThrow(why);
    await expect(asking.add(TART)).rejects.toThrow(why);
  },
);

test.each([
  [{ stages: 'bake' }, 'Could not read extension cakes. Fix /made-up/cakes/extension.json: stages'],
  [{ needs: [{ id: 'glop', version: '900.0.0' }], stages: 'new' }, 'Cakes requires glop 900.0.0 or newer (current: '],
  [{ needs: [{ id: 'pies', version: '1.0.0' }] }, 'needs.0.id: needs can only list glop'],
])('without an extension that works, its assets stay, and nobody changes them: %j', async (other, why) => {
  const { asking } = bakeryWith(other);
  const { notices, extensions } = await asking.project();
  expect(notices.join('\n')).toContain(why);
  expect(extensions).toMatchObject([{ id: 'cakes', problems: [expect.stringContaining(why)] }]);
  expect((await asking.find(ASSETS)).count).toBeGreaterThan(0);
  const { row, files } = await asking.show({ name: CAKE });
  expect(row).toMatchObject({ status: 'invalid', properties: { 'asset-type': ['cakes/cake'] } });
  expect(files?.length).toBeGreaterThan(0);
  await expect(asking.comment({ name: CAKE, text: 'Hi.', by: 'ann' })).rejects.toThrow(why);
  await expect(asking.add(TART)).rejects.toThrow(why);
});

test.each([
  [
    'type',
    { asset_types: [{ ...EXTENSION.asset_types[0], id: 'pie' }], tags: [], tools: [], validations: [] },
    'Unknown asset type cakes/cake',
  ],
  [
    'stage',
    {
      asset_types: [{ ...EXTENSION.asset_types[0], stages: ['fry', 'pack'] }],
      stages: [{ ...EXTENSION.stages[0], id: 'fry' }, EXTENSION.stages[1]],
      tools: [],
      validations: [],
    },
    'stage bake is not in asset type cake',
  ],
])('the files of an asset stay in sight when its extension calls its %s something else', async (_, other, why) => {
  const { asking } = bakeryWith(other);
  const { row, files, problems } = await asking.show({ name: CAKE });
  expect(row).toMatchObject({ status: 'invalid' });
  expect(problems.join('\n')).toContain(why);
  expect(files?.length).toBeGreaterThan(0);
});

test('a project can list the extensions that come with glop, and nobody has to install them', async () => {
  const own = extensionsIn(`${import.meta.dirname}/../../../../extensions`);
  const { root, asking, end: over } = bakery(() => finding(root, own)());
  end = over;
  const extensions = own.map(({ id, version = '' }) => ({ id, version }));
  putProject(root, { extensions });
  const project = await asking.project();
  expect(project.extensions).toEqual(own.map(({ id, name }) => ({ id, name, problems: [] })));
  expect(project.notices.join('\n')).not.toContain('not installed');
});

test('an asset needs the fields that its extension requires', async () => {
  const asset = { type: 'object', properties: { guests: { type: 'integer' } }, required: ['guests'] };
  const { asking } = bakeryWith({ data: { asset } });
  await expect(asking.add(TART)).rejects.toThrow("must have required property 'guests'");
});

const cake = { type: 'object', properties: { above: { $ref: '#/$defs/cake' } } };
test.each([
  [{ type: 'round' }, 'schema is invalid'],
  [{ $ref: '#' }, 'unknown schema reference #'],
  [{ $dynamicRef: '#' }, 'JSON Schema keyword $dynamicRef is not supported'],
  [{ ...cake, $defs: { cake } }, '#/$defs/cake leads back to itself'],
  [{ properties: { note: { type: 'string', pattern: '^(a+)+$' } } }, 'JSON Schema keyword pattern is not supported'],
])('an extension whose fields nobody could check is named before it has an asset: %j', async (asset, why) => {
  const { asking } = bakeryWith({ data: { asset } });
  expect((await asking.project()).notices.join('\n')).toContain(`Invalid asset data schema: ${why}`);
  await expect(asking.add(TART)).rejects.toThrow(why);
});

test('an icon that glop does not have is named, and what asked for it is still shown', async () => {
  const { root, asking } = bakeryWith({});
  const tabs = [{ id: 'all', name: 'All', icon: 'ladle', data: 'tasks', group: 'status', sort: 'name' }];
  put(
    root,
    'glop/pages.json',
    JSON.stringify({ format: 1, pages: [{ id: 'mine', name: 'Mine', icon: 'spoon', tabs }] }),
  );
  const { pages, notices } = await asking.project();
  expect(notices.filter((one) => one.startsWith('glop/pages.json'))).toEqual([
    expect.stringMatching(/Page Mine: .*spoon/u),
    expect.stringMatching(/Tab All: .*ladle/u),
  ]);
  expect(pages).toMatchObject([{ name: 'Mine', tabs: [{ name: 'All' }] }]);
});

test.each([[{}], [{ needs: [{ id: 'glop', version: '900.0.0' }] }]])(
  'a page of the project for some asset types has all of their assets, also while nobody can use their extension: %j',
  async (other) => {
    const { root, asking } = bakeryWith(other);
    const tabs = ['assets', 'activity'].map((data) => ({ id: data, name: data, data }));
    const page = { id: 'mine', name: 'Mine', filter: { 'asset-type': ['cakes/cake'] }, tabs };
    put(root, 'glop/pages.json', JSON.stringify({ format: 1, pages: [page] }));
    expect((await asking.project()).notices.filter((one) => one.includes('pages.json'))).toEqual([]);
    const { count } = await asking.find(ASSETS);
    expect((await asking.find({ tab: 'mine/assets' })).count).toBe(count);
    expect((await asking.find({ tab: 'mine/activity' })).count).toBeGreaterThan(count);
  },
);

test('a section of an extension lists what belongs to a record of its types', async () => {
  const asked = {
    id: 'asked',
    name: 'Asked for',
    data: 'work',
    by: ['requested-by'],
    types: ['user'],
    before: 'activity',
  };
  const { asking } = bakeryWith({ sections: [asked, { ...asked, id: 'pies', data: 'pies.assets' }] });
  const all = (await asking.project()).sections.map(({ id }) => id);
  expect(all.slice(-3)).toEqual(['properties', 'cakes/asked', 'activity']);
  const of = async (name: string) => (await asking.show({ name })).sections.find(({ id }) => id === 'cakes/asked');
  const { count } = await asking.find({ tab: 'Ann/cakes/asked' });
  expect(count).toBeGreaterThan(0);
  expect(await of('Ann')).toMatchObject({ name: 'Asked for', count });
  expect(await of(CAKE)).toBeUndefined();
});

test('a view without records has a tab for itself, and a tab that mixes this up is named', async () => {
  const notes = { id: 'notes', name: 'Notes', icon: 'text', lines: 'none', page: 'page/notes.js' };
  const { root, asking } = bakeryWith({ views: [notes, { ...notes, id: 'more' }] });
  const tabs = [
    { id: 'alone', name: 'Alone', views: ['cakes/notes'] },
    { id: 'both', name: 'Both', data: 'tasks', views: ['cakes/notes', 'board'] },
    { id: 'two', name: 'Two', views: ['cakes/notes', 'cakes/more'] },
    { id: 'board', name: 'Board', views: ['board'] },
    { id: 'empty', name: 'Empty' },
  ];
  put(root, 'glop/pages.json', JSON.stringify({ format: 1, pages: [{ id: 'mine', name: 'Mine', tabs }] }));
  const { pages, notices } = await asking.project();
  expect(pages[0]?.tabs).toMatchObject([
    { id: 'alone', views: ['cakes/notes'], first: 'cakes/notes' },
    { id: 'both', views: ['board'], first: 'board' },
    { id: 'two', first: 'cakes/notes' },
  ]);
  expect(notices.filter((one) => one.startsWith('glop/pages.json'))).toEqual([
    'glop/pages.json: Tab Both uses standalone view cakes/notes, which does not show records. Move it to a tab without data',
    'glop/pages.json: Tab Two has no data and can only specify one view',
    'glop/pages.json: Tab Board uses view board, which requires data. Add a data property',
    'glop/pages.json: Tab Empty is missing data. Add data, or specify a standalone view in views',
  ]);
});

const mine = (tab: object) => [{ id: 'mine', name: 'Mine', tabs: [{ id: 'all', name: 'All', data: 'tasks', ...tab }] }];
test.each([
  ['pages', mine({ icon: 'ladle' }), 'Tab All: unknown icon ladle'],
  ['pages', mine({ views: ['shelf'] }), 'Tab All uses unknown view shelf'],
  ['pages', mine({ views: ['pies/shelf'] }), 'Tab All uses view pies/shelf, which is not available here'],
  ['pages', mine({ group: 'taste' }), 'Tab All references property taste, which is not available for these records'],
  ['pages', mine({ filter: { status: 'eaten' } }), 'Tab All uses unknown value eaten for Status'],
  ['pages', mine({ filter: { status: true } }), 'pages.0.tabs.0.filter.status: use text in quotes, a number or a list'],
  [
    'pages',
    mine({ data: 'assets' }).map((page) => Object.assign(page, { filter: { 'asset-type': 'cakes/pie' } })),
    'Page Mine uses unknown value cakes/pie for Asset type',
  ],
  ['statuses', [{ id: 'raw', name: 'Raw', category: 'cold' }], 'statuses.0.category: use to-do, in-progress, done or'],
  [
    'properties',
    [{ id: 'by', name: 'Baker', types: ['task'], kind: 'text' }],
    'Property Baker conflicts with the reserved glop option --by',
  ],
])('a mistake that somebody made in %s by hand is named with its file: %j', async (file, saved, why) => {
  const { root, asking } = bakeryWith({});
  put(root, `glop/${file}.json`, JSON.stringify({ format: 1, [file]: saved }));
  expect((await asking.project()).notices).toContainEqual(expect.stringContaining(`glop/${file}.json: ${why}`));
});

test.each([
  ['mine/done', { page: 'mine', tab: 'done' }, []],
  ['menu', { page: 'work' }, ['glop/pages.json: default_page references unknown page menu. Use work or mine']],
  [
    'mine/menu',
    { page: 'work' },
    ['glop/pages.json: default_page references unknown tab menu on page Mine. Use all or done'],
  ],
])('a project opens at the page it names, or at its first one when %s is not there', async (named, place, wrong) => {
  const { root, asking } = bakeryWith({});
  const own = [...mine({}), ...mine({ id: 'done', name: 'Done' })];
  const [page] = mine({});
  const pages = [WORK, { ...page, tabs: own.flatMap(({ tabs }) => tabs) }];
  put(root, 'glop/pages.json', JSON.stringify({ format: 1, default_page: named, pages }));
  const { opens, notices } = await asking.project();
  expect(opens).toEqual(place);
  expect(notices.filter((one) => one.includes('pages.json'))).toEqual(wrong);
});

test('two asset types with one name say which extension they are from', async () => {
  const pies = extensionIn('pies', '/made-up/pies', JSON.stringify({ ...EXTENSION, id: 'pies', name: 'Pies' }));
  const made = bakery(() => ({ ...INSTALLED(), extensions: [installed({}), pies] }));
  ({ end } = made);
  const extensions = ['cakes', 'pies'].map((id) => ({ id, version: '0.0.0' }));
  putProject(made.root, { extensions });
  const { properties } = await made.asking.project();
  const named = [{ name: 'Cake (Cakes)' }, { name: 'Cake (Pies)' }];
  expect(properties.find(({ name }) => name === 'Asset type')).toMatchObject({ choices: named });
  await expect(made.asking.add(TART)).rejects.toThrow('Use cakes/cake or pies/cake');
  const { row } = await made.asking.add({ ...TART, assetType: 'Cake (Pies)' });
  expect(row).toMatchObject({ properties: { 'asset-type': ['pies/cake'] } });
});
