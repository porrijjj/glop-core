import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { z } from 'zod';
import { bakery, EXTENSION, INSTALLED, putProject, shut } from '#backend/calls/sample.ts';
import { command } from './command.ts';
import { commandFor } from './command/options.ts';
import { commands } from './named.ts';

const { root, end } = bakery();
/** A folder that is in no project. */
const elsewhere = `${root}-elsewhere`;
afterAll(() => {
  end();
  rmSync(elsewhere, { recursive: true, force: true });
});

const programs = { page: '', start: () => {}, browse: () => Promise.resolve(false) };
const typed = {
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
const run = (...argv: string[]) => command(argv, { ...typed, folder: join(root, 'art') }, INSTALLED);

test('somebody works on a task from its first day to its last', async () => {
  const added = await run('add', 'task', 'Bake bread', '--requested-by', 'Ann', '--description', 'With seeds.');
  const [id = ''] = added.text.split(' ');
  expect(added).toEqual({ isFine: true, code: 0, text: `${id} Bake bread (Task, To do)` });
  await run('assign', 'bake bread', 'ann');
  const [comment = ''] = (await run('comment', id, 'Which seeds?')).text.split(' ');
  await run('reply', id, comment, 'Poppy.');
  const { text } = await run('show', 'bake bread');
  expect(text).toContain(`${id} Bake bread (Task, To do, Ann)`);
  expect(text).toMatch(/With seeds\.[^]*Which seeds\?\n {4}\w+ Ann: Poppy\./u);
  await run('move', id, 'done');
  expect((await run('find', 'bake', '--status', 'Done')).text).toBe(`${id} Bake bread (Task, Done, Ann)`);
  expect((await run('find', '--tab', 'bake bread/activity')).text).toContain('Poppy.');
});

test('whoever looks for something hears which folder nobody can look into', async () => {
  const closed = 'glop/tasks: could not be opened';
  const open = shut(root, 'glop/tasks');
  try {
    const { text } = await run('find', 'plums');
    expect(text).toContain(`Notice: ${closed}`);
    expect(text).toContain('Nothing found.');
    expect((await run('show', 'plums')).text).toContain(closed);
  } finally {
    open();
  }
  const openAll = shut(root, 'glop');
  try {
    expect((await run('add', 'task', 'Buy plums', '--requested-by', 'Ann')).text).toContain('glop cannot be accessed');
  } finally {
    openAll();
  }
});

test('a file is handed in and judged from the folder somebody is in', async () => {
  const base = ['lantern lantern-0', '--part', 'base'];
  const info = 'lantern-0/base.txt={"tools": [{"name": "Oven"}]}';
  const { text } = await run('hand-in', ...base, 'lantern-0/base.txt', '--file-info', info);
  expect((await run('file', 'art/lantern-0/base.txt')).text).toContain('Oven');
  expect(text).toMatch(
    /^Lantern lantern-0, base, bake: handed in, revision \w{8}\nbase, bake: In review\n {2}Needs Taste$/u,
  );
  expect((await run('show', 'lantern lantern-0')).text).toMatch(
    /Stages\n {2}bake: Do it\.\n {4}Done when: It is done\./u,
  );
  const revision = ['--revision', text.replace(/^.*revision (\w+)[^]*$/u, '$1')];
  mkdirSync(elsewhere);
  writeFileSync(join(elsewhere, 'photo.png'), 'Dark');
  const judged = await run(
    'review',
    ...base,
    'needs-changes',
    'Too dark',
    ...revision,
    '--by',
    'Theo',
    '--user-type',
    'person',
    '--evidence',
    join(elsewhere, 'photo.png'),
  );
  expect(judged.text).toContain('base, bake: Needs changes');
  const photo = 'art/lantern-0/evidence/photo.png';
  expect(readFileSync(join(root, photo), 'utf8')).toBe('Dark');
  const step = ['show', ...base, '--stage', 'bake'];
  expect((await run(...step)).text).toContain(`Evidence: ${photo}\n`);
  writeFileSync(join(root, photo), 'Bright');
  expect((await run(...step)).text).toContain(`Evidence: ${photo} (changed)\n`);
  const several = await run('comment', 'lantern lantern-0', 'Look', '--files', 'lantern-0/*.txt');
  expect(several.text).toContain('Wildcards are not supported; repeat --files for each file');
});

test('whoever makes or reviews a step sees the files before it and what was said about them', async () => {
  const cake = 'lantern lantern-0';
  const base = [cake, '--part', 'base'];
  const { text } = await run('hand-in', ...base, 'lantern-0/base.txt');
  const revision = ['--revision', text.replace(/^.*revision (\w+)[^]*$/u, '$1')];
  const theo = ['--by', 'Theo', '--user-type', 'person'];
  await run('result', ...base, 'taste', 'pass', 'Sweet', '--file', 'base.txt', ...revision);
  await run('add-part', cake, 'lid', 'bake');
  for (const part of ['top', 'lid']) await run('plan', cake, 'bake', '--part', part, '--after', 'base.bake');
  expect((await run('show', cake)).text).not.toContain('Approvals');
  await run('review', ...base, 'approved', 'Good.\nGlaze the edge later.', ...revision, ...theo);
  expect((await run('show', cake)).text).toMatch(
    /\n\nPrevious approved steps\n {2}base, bake \(before lid, bake; top, bake\)\n {4}\w{8} by Ann: art\/lantern-0\/base\.txt\n {4}Review by .*, approved: Good\.\n {4}Glaze the edge later\.\n {6}Taste, pass \(art\/lantern-0\/base\.txt\): Sweet\n\n/u,
  );
  const step = ['show', cake, '--stage', 'bake', '--part'];
  expect((await run(...step, 'base')).text).toMatch(/\n {2}Files\n {4}art\/lantern-0\/base\.txt\n[^]*Sweet[^]*Good\./u);
  const { text: fresh } = await run(...step, 'lid', '--fresh');
  expect(fresh).toContain('art/lantern-0/base.txt');
  expect(fresh).not.toMatch(/Sweet|Good|Glaze|Needs/u);
  expect((await run('hand-in', cake, 'lantern-0/base.txt')).text).toMatch(/\nbake is waiting for .*lid, bake/u);
  writeFileSync(join(root, 'art/lantern-0/base.txt'), 'Glazed');
  expect((await run(...step, 'base')).text).toContain('  Needs ');
  await run('hand-in', ...base, 'lantern-0/base.txt');
  const earlier =
    /Previous hand-ins\n {4}Revision \w{8} by Ann, .*\n {6}Files\n {8}art\/lantern-0\/base\.txt \(changed\)\n/u;
  expect((await run(...step, 'base')).text).toMatch(
    new RegExp(`${earlier.source}[^]*Good[^]*base\\.txt \\(changed\\)\\): Sweet`, 'u'),
  );
  const { text: again } = await run(...step, 'base', '--fresh');
  expect(again).toMatch(earlier);
  expect(again).not.toMatch(/Sweet|Good|Glaze|Needs/u);
});

test('what a choice is for is there before any record has it', async () => {
  const folder = `${root}-empty`;
  mkdirSync(folder);
  const inside = { ...typed, folder };
  await command(['init', 'Pier'], inside, INSTALLED);
  const uses = { id: EXTENSION.id, version: EXTENSION.version, from: 'https://example.com/cakes.zip' };
  putProject(folder, { name: 'Pier', extensions: [uses] });
  const { text } = await command(['choices', 'asset-type'], inside, INSTALLED);
  rmSync(folder, { recursive: true, force: true });
  expect(text).toMatch(/^Asset type\n {2}Cake: \S/u);
});

test('from a worktree, a path is the file there and never the one with that path in the project', async () => {
  const oven = `${root}-oven`;
  const git = join(root, '.git/worktrees/oven');
  for (const folder of [git, join(oven, 'glop'), join(oven, 'art/lantern-0')]) mkdirSync(folder, { recursive: true });
  writeFileSync(join(git, 'commondir'), '../..\n');
  writeFileSync(join(oven, '.git'), `gitdir: ${git}\n`);
  writeFileSync(join(oven, 'glop/project.json'), '{}');
  writeFileSync(join(oven, 'art/lantern-0/base.txt'), 'Burnt');
  const there = async (...argv: string[]) =>
    (await command(argv, { ...typed, folder: join(oven, 'art') }, INSTALLED)).text;
  const main = `${root.replaceAll('\\', '/')}/art/lantern-0`;
  const shown = await there('comment', 'eggs', '--files', 'lantern-0/base.txt', '--json');
  const { comment } = z
    .object({ comment: z.object({ files: z.tuple([z.object({ path: z.string() })]) }) })
    .parse(JSON.parse(shown));
  expect(readFileSync(join(root, comment.files[0].path), 'utf8')).toBe('Burnt');
  const handIn = ['hand-in', 'lantern lantern-0', '--part', 'base'];
  expect(await there(...handIn, 'lantern-0/base.txt')).toContain(`is outside ${main}. Move it into that folder first`);
  expect(await there(...handIn, 'base.txt')).toContain('File not found');
  expect(await there(...handIn, `${main}/base.txt`)).toContain('handed in');
  expect(await there('file', 'lantern-0/base.txt')).toContain(`Use ${main}/base.txt`);
  rmSync(oven, { recursive: true, force: true });
});

test('a folder becomes a project once, and what is in it stays', async () => {
  const folder = `${root}-new`;
  mkdirSync(folder);
  const inside = { ...typed, folder };
  const init = () => command(['init', 'Harbor'], inside, INSTALLED);
  const latin = Buffer.from('Sei nett, Jürgen.', 'latin1');
  writeFileSync(join(folder, 'AGENTS.md'), latin);
  expect((await init()).text).toContain('AGENTS.md is not UTF-8 text');
  expect(readFileSync(join(folder, 'AGENTS.md'))).toEqual(latin);
  writeFileSync(join(folder, 'AGENTS.md'), 'Be kind.\r\n');
  expect((await init()).text).toContain('Initialized project Harbor');
  expect((await init()).text).toContain('A glop project already exists in');
  expect(readFileSync(join(root, '.glop/projects.json'), 'utf8')).toContain('-new"');
  const added = await command(['add', 'task', 'Build a pier', '--requested-by', 'Ann'], inside, INSTALLED);
  const { text } = await command(['project'], inside, INSTALLED);
  const agents = readFileSync(join(folder, 'AGENTS.md'), 'utf8');
  rmSync(folder, { recursive: true, force: true });
  expect(added.text).toContain('Build a pier (Task, To do)');
  expect(text).not.toContain('Notice');
  expect(agents).toMatch(/^Be kind\.\r\n\r\nThis project uses glop.*\r\n$/u);
});

test('somebody says who they are outside of any project, and glop never signs for them by itself', async () => {
  const nowhere = { ...typed, folder: tmpdir(), env: {} };
  expect((await command(['you'], nowhere, INSTALLED)).text).toContain('Provide your name');
  expect((await command(['you', 'Theo'], nowhere, INSTALLED)).text).toContain('You are Theo');
  const { text } = await command(['comment', 'eggs', 'Six'], { ...nowhere, folder: root }, INSTALLED);
  expect(text).toBe('Specify who made this change, with --by or GLOP_BY');
});

test.each([
  [['add', 'task', 'Pie'], 'Specify who requested Pie, with --requested-by'],
  [['add', 'task', 'Pie', '--requested-by', 'Ann', '--descripton', 'Hot'], '--description, '],
  [['add', 'user', 'Whisk'], 'Specify whether Whisk is a person or an agent, with --user-type'],
  [['assign', 'eggs', 'Whisk'], 'or add an agent with glop add user NAME --user-type agent'],
  [['assign', 'lantern lantern-0', 'Ann'], 'Cannot assign anyone to Lantern lantern-0 as a whole right now'],
  [['review', 'lantern lantern-0', 'approved', 'Good'], '--revision is missing'],
  [['find', '--status', 'Lost'], 'Lost is not a value of Status. Use '],
  [['find', '--color', 'red'], 'Cannot filter by color. Use '],
  [['find', '--group', 'color'], 'Cannot group by color. Use '],
  [['add', 'cake', 'Pie'], 'TYPE: use epic, task, asset, user. See glop help add'],
  [['comment', 'eggs', ' '], 'TEXT: cannot be empty'],
  [['comment', 'eggs', '--files', 'http://[::1'], '--files: http://[::1 is not a valid web URL'],
  [
    ['comment', 'eggs', '--files', 'https://ann:pie@example.com'],
    '--files: URL must not include a username or password.',
  ],
  [['paint', 'eggs'], 'Unknown command: paint'],
  [['tools', 'saw'], 'saw is not a tool. Use Mixer'],
  [['show', 'eggs', '--project', '../gone'], 'No glop project found in '],
])('glop %j is refused', async (argv, why) => {
  const { isFine, text } = await run(...argv);
  expect(isFine).toBe(false);
  expect(text).toContain(why);
});

test.each(Object.keys(commands).map(commandFor))('glop help %s explains all it takes', async (name) => {
  const { isFine, text } = await run('help', name);
  expect(isFine).toBe(true);
  expect(text).not.toMatch(/ {2}\n|undefined/u);
});

test.each([
  ['set', true],
  ['plan', true], // only a list that takes the place of the one before
  ['comment', false], // whose files are new each time
])('glop help %s says that none clears a value: %s', async (name, says) => {
  expect((await run('help', name)).text.endsWith('\n\nUse none to clear a value')).toBe(says);
});
