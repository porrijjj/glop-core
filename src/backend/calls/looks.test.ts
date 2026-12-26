import { afterAll, expect, test } from 'vitest';
import type { Now } from '#backend/cache/now.ts';
import { Project } from '#backend/cache/project.ts';
import { INSTALLED } from '#backend/cache/sample-extension.ts';
import { RandomProject } from '#backend/cache/sample.ts';
import type { Change } from '#backend/files/change.ts';
import { put, putHalf, remove, taskNamed } from '#backend/files/sample.ts';
import { look } from '#backend/files/look.ts';
import { change } from '#backend/files/save.ts';
import { Looks } from './looks.ts';

const { root } = new RandomProject(1);
afterAll(() => {
  remove(root);
});
const add = (name: string) => (all: Change) => all.record('tasks', taskNamed(name), { what: 'created', to: 'to-do' });
const says = ({ db }: Now) => db.all<[string]>("select said from items where kind = 'activity'").join();
const names = ({ db }: Now) => db.all<[string]>("select name from items where kind <> 'activity'").flat();

test('a first look says how far it is, and one that is stopped halfway leaves nothing behind', () => {
  const project = new Project('bakery', root, INSTALLED);
  try {
    const steps = project.lookFirst({ ...look(root), since: project.version() });
    const [first, second] = [steps.next().value, steps.next().value];
    expect(first).toBeGreaterThan(0);
    expect(second).toBeLessThan(1);
    expect(() => steps.throw(new Error('Stop'))).toThrow('Stop');
    expect(project.ask(names)).toEqual([]);
    project.look();
    expect(project.ask(names)).toContain('Ann');
  } finally {
    project.close();
  }
});

test('a change knows what another program saved right before it, and what it saved itself shows at once', async () => {
  const project = new Project('bakery', root, INSTALLED);
  const looks = new Looks();
  try {
    await looks.aside(project, root);
    change(root, add('Whisk'));
    expect((await looks.save(project, root, names)).answer).toContain('Whisk');
    await looks.aside(project, root);
    const saved = await looks.save(project, root, (_, all) => add('Flour')(all));
    expect(await looks.follow(project, root, saved)).toBe(project.version());
    expect(project.ask(names)).toContain('Flour');
  } finally {
    project.close();
  }
});

test('a change that a program left halfway is undone before anybody sees it', async () => {
  const project = new Project('bakery', root, INSTALLED);
  try {
    const place = 'glop/tasks/half-hhhhhhhhhh/task.json';
    putHalf(root, place, JSON.stringify(taskNamed('Half')));
    expect([...look(root).files.keys()]).toContain(place);
    await new Looks().aside(project, root);
    expect(project.ask(names)).not.toContain('Half');
    expect([...look(root).files.keys()]).not.toContain(place);
  } finally {
    project.close();
  }
});

test('an event corrected by hand is found by the first look of the glop that answers the page, and then by all', async () => {
  const project = new Project('bakery', root, INSTALLED);
  const first = (looks: Looks) => looks.aside(project, root, () => {});
  try {
    const id = change(root, (all) => {
      const { place } = add('Sugar')(all);
      return all.happened('tasks', place, { what: 'commented', text: 'Salty' });
    });
    await first(new Looks());
    await first(new Looks({ isThorough: true }));
    for (const event of [...look(root).files.keys()].filter((place) => place.includes(id)))
      put(root, event, JSON.stringify({ format: 1, what: 'commented', text: 'Sweetened' }));
    await first(new Looks());
    expect(project.ask(says)).toContain('salty');
    await first(new Looks({ isThorough: true }));
    expect(project.ask(says)).toContain('sweetened');
    await first(new Looks());
    expect(project.ask(says)).toContain('sweetened');
  } finally {
    project.close();
  }
});
