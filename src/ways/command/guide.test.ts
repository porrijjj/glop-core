import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { EXTENSION, INSTALLED, newProject, put, remove } from '#backend/calls/sample.ts';
import { command } from '#ways/command.ts';

let [home, folder, guides] = ['', '', ''];
beforeEach(() => {
  [home, folder, guides] = [newProject(), newProject(), newProject()];
  put(guides, 'start.md', 'Start here.');
  put(
    folder,
    'extension.json',
    JSON.stringify({ ...EXTENSION, about: 'Bake "round" cakes: all.', guide: 'guides/a.md' }),
  );
  put(folder, 'guides/a.md', 'Bake it.');
});
afterEach(() => {
  [home, folder, guides].forEach(remove);
});

const nothing = () => Promise.reject(new Error('Nothing here needs that'));
const run = async (...argv: string[]) => {
  const programs = { page: '', start: () => {}, browse: () => Promise.resolve(false) };
  const terminal = {
    home,
    folder: home,
    env: {},
    input: () => '',
    tell: () => {},
    get: nothing,
    run: nothing,
    own: [],
  };
  return (await command(argv, { ...terminal, programs, guides }, INSTALLED)).text;
};
/** What the skill of the extension is called. */
const NAME = `glop-${EXTENSION.id}`;
const skill = (place: string) => join(home, place, 'skills', NAME);

test('an agent finds the guide of an extension as long as that is installed', async () => {
  expect(await run('install', folder)).toContain(`Installed agent skills glop and ${NAME} in `);
  expect(await run('install', folder)).not.toContain('agent skill'); // since nothing is new
  const said = readFileSync(join(skill('.claude'), 'SKILL.md'), 'utf8');
  expect(said).toContain(`---\nname: ${NAME}\ndescription: "Bake \\"round\\" cakes: all."\n---\n`);
  expect(readFileSync(join(skill('.agents'), 'SKILL.md'), 'utf8')).toBe(said);
  expect(await run('guide', 'cakes')).toMatch(/^Bake it\.\n\nReferenced files are in .*guides$/u);
  expect(await run('guide')).toMatch(/^Start here\.[^]*glop guide cakes/u);
  const list = readFileSync(join(home, '.glop/extensions.json'), 'utf8');
  put(home, '.glop/extensions.json', '{"format": 2}');
  expect(await run('guide')).toMatch(/^Start here\.[^]*extensions\.json: requires a newer/u);
  put(home, '.glop/extensions.json', list);
  put(guides, 'extending.md', 'Write it.');
  expect(await run('guide', 'extending')).toMatch(/^Write it\./u);
  remove(join(home, '.agents/skills/glop'));
  await run('uninstall', 'cakes');
  expect(readdirSync(join(home, '.claude/skills'))).toEqual(['glop']);
  expect(readdirSync(join(home, '.agents/skills'))).toEqual([]); // what somebody deleted stays away
});

test('agents get the skill of glop when somebody sets it up, and it stays away once it is deleted', async () => {
  const own = join(home, '.claude/skills/glop');
  await run('you');
  expect(existsSync(own)).toBe(false); // since nobody has said who they are
  expect(await run('you', 'Ann')).toMatch(/^You are Ann\n[^]*Installed agent skill glop in /u);
  expect(readFileSync(join(own, 'SKILL.md'), 'utf8')).toContain('glop guide');
  remove(own);
  expect(await run('you', 'Zoe')).not.toContain('agent skill');
  expect(existsSync(own)).toBe(false);
});

test('a skill of the same name that glop did not write stays as it is', async () => {
  put(skill('.claude'), 'SKILL.md', 'Mine');
  expect(await run('install', folder)).toContain(`${NAME} because it was not created by glop`);
  await run('uninstall', 'cakes');
  expect(readFileSync(join(skill('.claude'), 'SKILL.md'), 'utf8')).toBe('Mine');
  expect(existsSync(skill('.agents'))).toBe(false);
});
