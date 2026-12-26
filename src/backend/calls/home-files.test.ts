import { afterEach, beforeEach, expect, test } from 'vitest';
import { textsIn } from '#backend/files/look.ts';
import { Asking } from './ask-all.ts';
import { know, knownOn, servingOn } from './at-home.ts';
import { Here } from './here.ts';
import { finding } from './installed.ts';
import { bakery, EXTENSION, newProject, put, putProject, remove } from './sample.ts';

let [home, cafe] = ['', ''];
let project: ReturnType<typeof bakery>;
beforeEach(() => {
  [home, cafe] = [newProject(), newProject()];
  project = bakery();
  putProject(cafe, { name: 'Cafe' });
});
afterEach(() => {
  project.end();
  [home, cafe].forEach(remove);
});
const save = (name: string, says: string) => {
  put(home, `.glop/${name}.json`, says);
};
const saved = (name: string) => textsIn(home).text(`.glop/${name}.json`);

const NEWER = '{"format": 2, "new": true}';
const NOT_THIS = 'requires a newer version of glop; update glop';

test.each([
  [NEWER, /requires a newer version of glop; update glop$/u],
  ['{"format": 0, "old": true}', /uses an older format that this version of glop cannot read$/u],
  ['[]', /missing format; expected format 1$/u],
  ['{"format": 1, ', /not valid JSON\. Fix it or delete it to start fresh$/u],
])('a file of the home folder that says %s stays as it is, and only a broken one may be deleted', (says, why) => {
  save('projects', says);
  save('serve', says);
  expect(knownOn(home).why).toMatch(why);
  expect(() => servingOn(home)).toThrow(why);
  know(home, cafe);
  expect([saved('projects'), saved('serve')]).toEqual([says, says]);
});

test('without the lists of the home folder everything goes on that does not need them', async () => {
  put(home, 'cakes/extension.json', JSON.stringify(EXTENSION));
  save('extensions', JSON.stringify({ format: 1, extensions: [{ id: 'cakes', folder: `${home}/cakes` }] }));
  know(home, cafe);
  const before = [saved('projects'), saved('extensions')] as const;
  save('projects', NEWER);
  save('extensions', NEWER);
  const here = new Here(knownOn(home).saved, finding(home, []), home);
  const id = here.remember(project.root);
  const asking = new Asking(here, id);
  try {
    await asking.you({ name: 'Theo', project: undefined });
    const { projects, notices } = await asking.projects();
    expect(projects.map((one) => one.name)).toEqual(['Bakery']);
    expect(notices).toEqual([expect.stringContaining(`projects.json: ${NOT_THIS}`)]);
    await asking.add({ type: 'task', name: 'Grind beans', requestedBy: 'Theo' });
    const asset = asking.set({ name: 'Lantern lantern-0', description: 'Red' });
    await expect(asset).rejects.toThrow(`extensions.json: ${NOT_THIS}`);
    expect((await asking.project()).notices.join('\n')).not.toContain('not installed');

    save('projects', before[0]);
    save('extensions', before[1]);
    const now = await asking.projects();
    expect([now.projects.map((one) => one.name), now.notices]).toEqual([['Bakery', 'Cafe'], []]);
    await asking.set({ name: 'Lantern lantern-0', description: 'Red' });
  } finally {
    here.close();
  }
});

test('while nobody can read who you are, a project can be read and nobody becomes a new person', async () => {
  const here = new Here([{ id: 'bakery', folder: project.root }], finding(home, []), home);
  const asking = new Asking(here, 'bakery');
  try {
    save('you', '{');
    const { you, notices } = await asking.project();
    expect([you, notices[0]]).toEqual([null, expect.stringContaining('instead of deleting it')]);
    await expect(asking.you({ name: 'Theo' })).rejects.toThrow('you.json: not valid JSON');
    await expect(asking.projects()).rejects.toThrow('you.json: not valid JSON');
    expect(saved('you')).toBe('{');
  } finally {
    here.close();
  }
});
