import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { INSTALLED } from '#backend/cache/sample-extension.ts';
import { RandomProject } from '#backend/cache/sample.ts';
import { newId } from '#backend/files/ids.ts';
import { newProject, remove } from '#backend/files/sample.ts';
import { calls } from '#calls/list.ts';
import { drafts, keepDraft } from './drafts.ts';
import { Here } from './here.ts';
import { does } from './list.ts';

type Turn = readonly [window: string, turn: number];
const DRAFT = newId();

/** One project, and a folder for whoever uses this computer. */
function computer() {
  const [{ root }, home] = [new RandomProject(1), newProject()];
  const here = new Here([{ id: 'bakery', folder: root }], INSTALLED, home);
  const draftsOf = async (by: string) => {
    for await (const now of drafts(here, calls.drafts.takes.parse({ project: 'bakery', by }))) return now.drafts;
    throw new Error('It ended');
  };
  /** What a window writes for the `turn`th time, when it knew what `was` says. */
  const write = (by: string, [window, turn]: Turn, text?: string, was?: Turn) =>
    keepDraft(
      here,
      calls.keepDraft.takes.parse({
        project: 'bakery',
        by,
        place: 'say/eggs',
        draft: text === undefined ? null : { id: DRAFT, text },
        from: { window, turn },
        ...(was && { was: { window: was[0], turn: was[1] } }),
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
  await write(ann, ['a', 1], 'Six eggs');
  const other = newId();
  await write(other, ['a', 1], 'Not yours');
  await expect(write('no ID', ['a', 1], 'Nobody could read the file any more')).rejects.toThrow('not a valid ID');
  expect(await draftsOf(ann)).toMatchObject({ 'say/eggs': { text: 'Six eggs' } });
  expect(await draftsOf(other)).toEqual({});
  await write(ann, ['a', 2]);
  expect(await draftsOf(ann)).toEqual({});
});

test('a window never writes over what it does not know, and after 90 days it is forgotten', async () => {
  const { draftsOf, write, be } = its;
  const ann = await be('Ann');
  const said = async (answer: ReturnType<typeof write>) => {
    const { now, isOther } = await answer;
    return [now?.text, isOther];
  };
  expect(await said(write(ann, ['a', 2], 'Six eggs'))).toEqual(['Six eggs', false]);
  expect(await said(write(ann, ['a', 1], 'Six'))).toEqual(['Six eggs', false]); // it came too late
  expect(await said(write(ann, ['b', 1], 'Ten eggs'))).toEqual(['Six eggs', true]);
  expect(await said(write(ann, ['b', 2]))).toEqual(['Six eggs', false]);
  expect(await said(write(ann, ['b', 3], 'Ten eggs', ['a', 2]))).toEqual(['Ten eggs', false]);
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 91 * 86_400_000 });
  expect(await draftsOf(ann)).toEqual({});
});
