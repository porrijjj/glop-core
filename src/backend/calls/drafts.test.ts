import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { INSTALLED } from '#backend/cache/sample-extension.ts';
import { RandomProject } from '#backend/cache/sample.ts';
import { newId } from '#backend/files/ids.ts';
import { newProject, remove } from '#backend/files/sample.ts';
import { calls } from '#calls/list.ts';
import { drafts, keepDraft } from './drafts.ts';
import { Here } from './here.ts';
import { does } from './list.ts';

/** One project, and a folder for whoever uses this computer. */
function computer() {
  const [{ root }, home] = [new RandomProject(1), newProject()];
  const here = new Here([{ id: 'bakery', folder: root }], INSTALLED, home);
  const draftsOf = async (by: string) => {
    for await (const now of drafts(here, calls.drafts.takes.parse({ project: 'bakery', by }))) return now.drafts;
    throw new Error('It ended');
  };
  const write = (by: string, was: string[], text?: string) =>
    keepDraft(
      here,
      calls.keepDraft.takes.parse({
        project: 'bakery',
        by,
        place: 'say/eggs',
        was,
        draft: text === undefined ? null : { text },
      }),
    );
  const be = async (name: string) => (await does.you(here, { name })).you.id;
  const end = () => {
    here.close();
    [root, home].forEach(remove);
  };
  return { draftsOf, write, be, end };
}
let its: ReturnType<typeof computer>;
beforeEach(() => {
  its = computer();
});
afterEach(() => {
  vi.useRealTimers();
  its.end();
});

test('only the user of this computer gets what they have written and not sent', async () => {
  const { draftsOf, write, be } = its;
  const ann = await be('Ann');
  await write(ann, [], 'Six eggs');
  const other = newId();
  await write(other, [], 'Not yours');
  await expect(write('no ID', [], 'Nobody could read the file any more')).rejects.toThrow('not a valid ID');
  expect(await draftsOf(ann)).toEqual({ 'say/eggs': { text: 'Six eggs' } });
  expect(await draftsOf(other)).toEqual({});
  await write(ann, ['Six eggs']);
  expect(await draftsOf(ann)).toEqual({});
});

test('a window never writes over what another one wrote, and after 90 days it is forgotten', async () => {
  const { draftsOf, write, be } = its;
  const ann = await be('Ann');
  await write(ann, [], 'Six eggs');
  expect(await write(ann, ['Six'], 'Ten eggs')).toEqual({ other: { text: 'Six eggs' } });
  expect(await write(ann, ['Six'])).toEqual({ other: { text: 'Six eggs' } });
  expect(await write(ann, ['Six eggs'], 'Ten eggs')).toEqual({});
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 91 * 86_400_000 });
  expect(await draftsOf(ann)).toEqual({});
});
