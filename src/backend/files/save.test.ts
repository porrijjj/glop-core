import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import * as formats from './formats.ts';
import { onDisk, outline } from './look.ts';
import * as places from './places.ts';
import { readShared, readTask } from './read.ts';
import { ANN, addProject, addSample, addUser, newProject, put, read, remove, type Sample } from './sample.ts';
import { change } from './save.ts';

const root = newProject();
let sample: Sample;
beforeAll(() => {
  addProject(root);
  sample = change(root, (all) => {
    addUser(all, 'Ann', ANN);
    return addSample(root, all, 'lantern');
  });
});
afterAll(() => {
  remove(root);
});

/** Every file of the project with its text, and every folder. */
const everything = () => {
  const found = readdirSync(root, { recursive: true, withFileTypes: true }).filter(
    (one) => !join(one.parentPath, one.name).includes(places.MADE),
  );
  return found.map((one) => [
    one.name,
    one.isFile() ? readFileSync(join(one.parentPath, one.name), 'utf8') : 'a folder',
  ]);
};

const eggs = () => places.textOf('tasks', sample.eggs.place);
const about = (words: string) => (now: formats.Task) => ({ ...now, about: words });

test.each([Number.NaN, Number.POSITIVE_INFINITY])(
  'what refuses a change, such as %d, leaves every file as it was',
  (value) => {
    const before = everything();
    const save = () => {
      change(root, (all) => {
        all.edit(formats.task, eggs(), about('Ten.'));
        const judged = { step: 'base.bake', hand_in: sample.handIn, finding: 'Good.', data: { value } };
        all.happened('assets', sample.lantern.place, {
          what: 'validated',
          ...judged,
          validation: 'taste',
          outcome: 'pass',
        });
      });
    };
    expect(save).toThrow('data');
    expect(everything()).toEqual(before);
  },
);

test('nothing is changed in a project that another glop saved, or while nobody can read what it says', () => {
  const says = readFileSync(join(root, places.PROJECT), 'utf8');
  const before = everything();
  const saving = (project: string) => () => {
    put(root, places.PROJECT, project);
    change(root, (all) => {
      all.edit(formats.task, eggs(), about('Ten.'));
    });
  };
  const newer = JSON.stringify({ format: 9, edition: 9, new: true });
  expect(saving(newer)).toThrow('This project requires a newer version of glop');
  expect(saving(`<<<<<<< one\n${newer}\n=======\n${says}\n>>>>>>> other\n`)).toThrow(
    'contains Git merge conflict markers',
  );
  expect(saving(says.replace('"format": 1', '"format": 2'))).toThrow('project.json: requires a newer version of glop');
  put(root, places.PROJECT, says);
  expect(everything()).toEqual(before);
});

test.each([
  ['"format": 2', 'requires a newer version of glop; update glop'],
  ['"format": 0', 'uses an older format that this version of glop cannot read'],
  ['"other": 1', 'missing format; expected format 1'],
])('a file with %s is refused for that alone, and nothing else is', (says, why) => {
  const place = places.textOf('tasks', sample.milk.place);
  const before = readFileSync(join(root, place), 'utf8');
  put(root, place, before.replace('"format": 1', says).replace('"name"', '"called"'));
  const files = onDisk(root);
  const { tasks, problems } = outline(files);
  const wrong = [...tasks.values()].flatMap((one) => readTask(files, one).problems);
  put(root, place, before);
  expect([...problems, ...wrong]).toEqual([{ place, why, isLost: true }]);
});

test('a change that fails halfway is undone', () => {
  put(root, 'glop/tags/blocked', 'a file where a folder has to be');
  const before = everything();
  const save = () => {
    change(root, (all) => {
      all.edit(formats.task, eggs(), about('Ten.'));
      addUser(all, 'Bo');
      all.add(formats.marker, 'glop/tags/blocked/glop.json', { asset: sample.lantern.id });
    });
  };
  expect(save).toThrow('Nothing was saved');
  expect(everything()).toEqual(before);
  rmSync(join(root, 'glop/tags/blocked'));
});

test('nothing takes the place of what somebody else changed by hand at the same time', () => {
  const file = join(root, eggs());
  const mine = readFileSync(file, 'utf8').replace('Six of them.', 'Changed by hand.');
  const save = () => {
    change(root, (all) => {
      all.edit(formats.task, eggs(), about('Ten.'));
      writeFileSync(file, mine);
    });
  };
  expect(save).toThrow('Try again');
  expect(readFileSync(file, 'utf8')).toBe(mine);
});

test('a file with a name that is taken gets a number, and the same file is not copied again', () => {
  put(root, 'elsewhere/base.txt', 'another base');
  const copy = () => change(root, (all) => all.copy(join(root, 'elsewhere/base.txt'), 'art/lantern'));
  expect([copy(), copy()]).toEqual(['art/lantern/base-2.txt', 'art/lantern/base-2.txt']);
});

/** Puts a move into the project as if another computer had saved it this much later than now. */
function movedLater(hours: number, id: string): string {
  const place = places.eventAt(sample.milk.place, new Date(Date.now() + hours * 3_600_000), id);
  put(root, place, '{ "format": 1, "what": "moved", "to": "done" }');
  return place;
}
const milk = () => {
  const files = onDisk(root);
  const found = outline(files).tasks.get(sample.milk.id);
  if (!found) throw new Error('The sample is gone');
  return readTask(files, found);
};
const moveMilk = () => change(root, (all) => all.happened('tasks', sample.milk.place, { what: 'moved', to: 'to-do' }));

test('an event comes after the last one, but nothing comes after one from the future', () => {
  movedLater(1, 'wwwwwwwwww');
  const id = moveMilk();
  const events = milk().value?.events;
  expect(events?.map((one) => one.id)).toEqual([expect.any(String), sample.said, 'wwwwwwwwww', id]);
  expect(Date.now() - Number(events?.at(-1)?.at)).toBeLessThan(60_000); // it still says when it really happened
  const late = movedLater(24 * 365, 'xxxxxxxxxx');
  expect(moveMilk).toThrow(/^Nothing was saved because of .* timestamp is in the future/u);
  expect(milk().problems.map((one) => one.place)).toEqual([late]);
  rmSync(join(root, late));
});

test('two changes that Git put together can break a rule, and glop can correct it', () => {
  const place = places.textOf('tasks', sample.milk.place);
  const before = readFileSync(join(root, place), 'utf8');
  put(root, place, before.replace('"pull_request": null', '"pull_request": "https://example.org/pull/3"'));
  const { value, problems } = milk();
  expect([value?.text.name, problems.map((one) => one.why)]).toEqual([
    'Buy milk lantern',
    ['a pull request also requires a branch'],
  ]);
  const edit = (words: Partial<formats.Task>) => () => {
    change(root, (all) => {
      all.edit(formats.task, place, (now) => ({ ...now, ...words }));
    });
  };
  expect(edit({ about: 'Two.' })).toThrow('also requires a branch');
  edit({ pull_request: null })();
  expect(readFileSync(join(root, place), 'utf8')).toBe(before);
});

test('what a stopped program left halfway is undone by the next change', async () => {
  mkdirSync(join(root, 'art/empty'));
  const before = everything();
  const program = `
    import fs from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    const { renameSync } = fs;
    fs.renameSync = (from, to) => {
      renameSync(from, to);
      if (to.endsWith('task.json')) process.kill(process.pid, 'SIGKILL');
    };
    syncBuiltinESMExports();
    const formats = await import('#backend/files/formats.ts');
    const { change } = await import('#backend/files/save.ts');
    change(process.argv[1], (all) => {
      all.copy(process.argv[1] + '/glop/project.json', 'art/empty/new/deep');
      all.edit(formats.task, process.argv[2], (now) => ({ ...now, about: 'Ten.' }));
      all.happened('tasks', process.argv[3], { what: 'moved', to: 'done' });
    });`;
  await running(program, eggs(), sample.eggs.place);
  expect(everything()).not.toEqual(before);
  change(root, () => {});
  expect(everything()).toEqual(before);
});

test('a new file is never half written, also where one file cannot have two names', async () => {
  const before = everything();
  const program = `
    import fs from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    fs.linkSync = () => {
      throw new Error('This disk has no links');
    };
    fs.copyFileSync = (_, to) => {
      fs.writeFileSync(to, '{ "what": ');
      process.kill(process.pid, 'SIGKILL');
    };
    syncBuiltinESMExports();
    const { change } = await import('#backend/files/save.ts');
    change(process.argv[1], (all) => all.happened('tasks', process.argv[2], { what: 'moved', to: 'done' }));`;
  expect(await running(program, sample.eggs.place)).toBe(0);
  const added = everything().filter(([name]) => !before.some(([known]) => known === name));
  expect(added.map(([, text]) => text?.trim())).toEqual([expect.stringMatching(/^\{.*"done".*\}$/su)]);
});

/** Runs a program of its own on the project, and gives its exit code. */
const running = (program: string, ...words: readonly string[]) =>
  new Promise<number | null>((resolve) => {
    const start = [
      '--import',
      import.meta.resolve('./no-disk-waits.ts'),
      '--input-type=module-typescript',
      '-e',
      program,
      root,
      ...words,
    ];
    spawn(process.execPath, start).on('close', resolve);
  });

test('programs that save at the same moment lose nothing', async () => {
  const program = `
    import * as formats from '#backend/files/formats.ts';
    import { change } from '#backend/files/save.ts';
    for (let n = 0; n < 10; n += 1)
      change(process.argv[1], (all) => {
        all.edit(formats.properties, 'glop/properties.json', ({ properties }) => ({
          properties: [...properties, { id: 'p' + properties.length, name: 'P', types: ['task'], kind: 'text' }],
        }));
      });`;
  put(root, places.PROPERTIES, '{ "format": 1, "properties": [] }');
  const run = () => running(program);
  expect(await Promise.all([run(), run(), run(), run()])).toEqual([0, 0, 0, 0]);
  expect(readShared(onDisk(root)).value.properties?.properties).toHaveLength(40);
}, 30_000);

test('what is wrong is named, and hides nothing else', () => {
  const conflict = '<<<<<<< one\n{}\n=======\n{}\n>>>>>>> other\n';
  put(root, 'glop/team/bo-zzzzzzzzzz.json', conflict);
  put(root, `glop/tasks/copy-${sample.milk.id}/task.json`, readFileSync(join(root, eggs()), 'utf8'));
  put(root, 'glop/tasks/gone-zzzzzzzzzz/activity/20260102-100000-000-zzzzzzzzzz.json', '{}');
  put(root, 'art/copy/glop.json', readFileSync(join(root, 'art/lantern/glop.json'), 'utf8'));
  put(root, 'glop/tags/Foo Bar.json', readFileSync(join(root, places.tagGroupAt('lantern')), 'utf8'));
  expect(() => places.partAt(sample.lantern.place, 'aux')).toThrow('reserved file name on Windows');
  put(root, 'glop/tasks/half-xxxxxxxxxx/task.json', readFileSync(join(root, eggs()), 'utf8'));
  const files = onDisk(root);
  const { tasks, problems } = outline(files);
  const half = [tasks.get('xxxxxxxxxx')].filter((found) => found !== undefined);
  const shared = readShared(files);
  expect(problems.map((one) => one.place).toSorted()).toEqual(
    [
      sample.milk.place,
      `glop/tasks/copy-${sample.milk.id}`,
      'glop/tasks/gone-zzzzzzzzzz',
      'art/copy/glop.json',
      'art/lantern/glop.json',
    ].toSorted(),
  );
  expect([...tasks.keys()].toSorted()).toEqual([sample.eggs.id, 'xxxxxxxxxx'].toSorted());
  expect(half.flatMap((found) => readTask(files, found).problems).map((one) => one.place)).toEqual([
    'glop/tasks/half-xxxxxxxxxx',
  ]);
  expect(read(sample).asset?.folder).toBeUndefined();
  expect(shared.problems.filter((one) => one.why.includes('conflict')).map((one) => one.place)).toEqual([
    'glop/team/bo-zzzzzzzzzz.json',
  ]);
  expect(shared.problems.map((one) => one.place)).toContain('glop/tags/Foo Bar.json');
  expect([...shared.value.users.keys()]).toContain(ANN);
});
