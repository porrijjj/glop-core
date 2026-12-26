import { afterEach, beforeEach, expect, test } from 'vitest';
import { INSTALLED } from '#backend/cache/sample-extension.ts';
import { RandomProject } from '#backend/cache/sample.ts';
import { ANN, addProject, newProject, put, remove } from '#backend/files/sample.ts';
import { look, textsIn } from '#backend/files/look.ts';
import { Asking } from '#backend/calls/ask-all.ts';
import { Here } from '#backend/calls/here.ts';

/** Two projects, and a folder for whoever uses this computer. */
function computer() {
  const [{ root: bakery }, cafe, home] = [new RandomProject(1), newProject(), newProject()];
  addProject(cafe);
  put(cafe, 'glop/statuses.json', textsIn(bakery).text('glop/statuses.json'));
  const folders = [bakery, cafe].map((folder, at) => ({ id: ['bakery', 'cafe'][at] ?? '', folder }));
  const here = new Here(folders, INSTALLED, home);
  return {
    home,
    bakery: new Asking(here, 'bakery'),
    cafe: new Asking(here, 'cafe'),
    folders: { bakery, cafe },
    end: () => {
      here.close();
      [bakery, cafe, home].forEach(remove);
    },
  };
}
let its: ReturnType<typeof computer>;
beforeEach(() => {
  its = computer();
});
afterEach(() => {
  its.end();
});

/** For who somebody is, said outside of any project. */
const IN_NONE = { project: undefined };

const teamOf = (root: string) => [...look(root).files.keys()].filter((place) => place.startsWith('glop/team/'));

test('you are the same user in every project, and on a team from the first thing you write there', async () => {
  const { bakery, cafe, folders } = its;
  expect((await cafe.project()).you).toBeNull();
  const { faces } = await bakery.faces({ name: 'Theo' });
  const { you } = await bakery.you({ name: 'Theo', color: 'teal' });
  expect(faces).toContainEqual(you.face);
  const shown = await Promise.all([bakery.projects(), bakery.project(), cafe.project()]);
  expect(shown.map((one) => one.you)).toEqual([you, you, you]);
  expect([(await cafe.project()).users, teamOf(folders.cafe)]).toEqual([[], []]);
  const { row } = await cafe.add({ type: 'task', name: 'Grind beans', requestedBy: 'theo', by: you.id });
  expect(row.name).toBe('Grind beans');
  expect((await cafe.project()).users).toEqual([you]);
  expect(teamOf(folders.cafe)).toEqual([`glop/team/${you.id}.json`]);
  expect(JSON.parse(textsIn(folders.cafe).text(`glop/team/${you.id}.json`))).toEqual({
    format: 1,
    name: 'Theo',
    type: 'person',
    about: null,
    manager: null,
    color: 'teal',
    deleted: false,
  });
});

test('somebody who is on a team goes on as the same user, and a new name is there once they write something', async () => {
  const { bakery, cafe } = its;
  const { people } = await bakery.people();
  expect(people).toMatchObject([{ id: ANN, name: 'Ann', projects: ['Bakery'] }]);
  await bakery.you({ as: 'ann' });
  const { you } = await bakery.you({ name: 'Ann Miller', ...IN_NONE });
  expect(you).toMatchObject({ id: ANN, name: 'Ann Miller' });
  expect([(await bakery.project()).you?.name, (await cafe.project()).you?.name]).toEqual(['Ann', 'Ann Miller']);
  const eggs = { name: 'Buy eggs lantern-0', text: 'Six' };
  await bakery.comment({ ...eggs, by: 'Codex' });
  expect((await bakery.project()).you?.name).toBe('Ann'); // somebody else wrote it
  await bakery.comment({ ...eggs, by: you.id });
  expect((await bakery.project()).users).toMatchObject([{ id: ANN, name: 'Ann Miller' }]);
});

test('whoever was set up on this computer can come back, also before they are in a project', async () => {
  const { bakery, folders } = its;
  const { you } = await bakery.you({ name: 'Theo', color: 'teal' });
  await bakery.you({ as: 'ann' });
  expect((await bakery.people()).people).toEqual([
    expect.objectContaining({ id: ANN, name: 'Ann', projects: ['Bakery'] }),
    { ...you, projects: [] },
  ]);
  const before = teamOf(folders.bakery);
  expect(await bakery.you({ as: 'theo' })).toMatchObject({ you });
  expect(teamOf(folders.bakery)).toEqual(before);
});

test('whoever comes back has the name that others gave them in a project meanwhile', async () => {
  const { bakery, folders } = its;
  await bakery.you({ name: 'Theo' });
  await bakery.you({ as: 'ann' });
  await bakery.you({ as: 'theo' });
  const file = String(teamOf(folders.bakery).find((place) => place.includes(ANN)));
  put(folders.bakery, file, textsIn(folders.bakery).text(file).replace('"Ann"', '"Ann Miller"'));
  expect((await bakery.you({ as: 'ann miller' })).you).toMatchObject({ id: ANN, name: 'Ann Miller' });
});

test('with a new name you are still the one a project knows by another name', async () => {
  const { bakery } = its;
  await bakery.you({ as: 'ann' });
  await bakery.you({ name: 'Zoe', ...IN_NONE });
  const eggs = { name: 'Buy eggs lantern-0', text: 'Six' };
  const { comment } = await bakery.comment({ ...eggs, by: 'zoe' });
  expect(JSON.stringify(comment.who)).toContain(ANN);
});

test('the name that a project still shows for you signs as you too, unless it is that of somebody else by now', async () => {
  const { bakery } = its;
  const rename = async (name: string) => {
    await bakery.you({ as: ANN });
    await bakery.you({ name, ...IN_NONE });
  };
  const eggs = { name: 'Buy eggs lantern-0', text: 'Six' };
  await rename('Zoe');
  const { comment } = await bakery.comment({ ...eggs, by: 'ann' });
  expect(JSON.stringify(comment.who)).toContain(ANN);
  await bakery.add({ type: 'user', name: 'Ann', userType: 'person' });
  await rename('Mia');
  const { comment: other } = await bakery.comment({ ...eggs, by: 'Ann' });
  expect(JSON.stringify(other.who)).not.toContain(ANN);
});

test('a new name is there at once in the project you are in, or nothing is saved', async () => {
  const { bakery, cafe, folders } = its;
  await bakery.add({ type: 'user', name: 'Bo', userType: 'person' });
  await bakery.you({ as: 'ann' });
  await bakery.you({ name: 'Zoe', color: 'lime' });
  expect((await bakery.project()).users).toContainEqual((await cafe.project()).you);
  const before = teamOf(folders.bakery);
  await expect(bakery.you({ name: 'bo' })).rejects.toThrow('Another user in Bakery is already named Bo');
  expect([(await cafe.project()).you?.name, teamOf(folders.bakery)]).toEqual(['Zoe', before]);
});

test('your name is refused where somebody else has it too, and nobody is added', async () => {
  const { bakery, folders } = its;
  const { you } = await bakery.you({ name: 'ann', ...IN_NONE });
  const before = teamOf(folders.bakery);
  const eggs = { name: 'Buy eggs lantern-0', text: 'Six' };
  await expect(bakery.comment({ ...eggs, by: 'Ann' })).rejects.toThrow(
    `Ann matches both you and another user in Bakery. Use ${ANN} for them, or choose another name`,
  );
  await expect(bakery.comment({ ...eggs, by: you.id })).rejects.toThrow('Another user in Bakery is already named Ann');
  await bakery.comment({ ...eggs, by: ANN });
  expect(teamOf(folders.bakery)).toEqual(before);
});

test('a file that says who you are is never written over while nobody can read it', async () => {
  const { bakery, home } = its;
  const { you } = await bakery.you({ name: 'Theo' });
  const said = textsIn(home).text('.glop/you.json');
  put(home, '.glop/you.json', `\u{FEFF}${said}`);
  expect((await bakery.you({ color: 'teal' })).you.id).toBe(you.id);
  put(home, '.glop/you.json', said.slice(5));
  await expect(bakery.you({ name: 'Theo' })).rejects.toThrow('you.json: not valid JSON');
  expect(textsIn(home).text('.glop/you.json')).toBe(said.slice(5));
});
