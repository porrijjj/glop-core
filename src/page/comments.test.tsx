// @vitest-environment happy-dom
import { expect, onTestFinished, test, vi } from 'vitest';
import { does, EXAMPLE, glopWith } from '#page/testing/glop.ts';
import { soon } from '#page/testing/soon.ts';
import { openPage } from './open.tsx';

/** A window with a record in a popup, beside whatever other windows there are. Gives the box for a new comment. */
function open(calls: string) {
  location.hash = `#/tasks/all?over=record/${EXAMPLE.lanterns}`;
  const page = document.createElement('div');
  document.body.append(page);
  onTestFinished(openPage(page, calls));
  return () => page.querySelector<HTMLTextAreaElement>('dialog textarea');
}
type Box = ReturnType<typeof open>;

/** React only hears of a value that the browser itself has set. */
function write(box: Box, text: string) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(box(), text);
  box()?.dispatchEvent(new Event('input', { bubbles: true }));
}
const enter = (box: Box) => box()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
const says = (...boxes: readonly Box[]) => boxes.map((box) => box()?.value);

/** Two windows in which the same is written, and all that is saved from there. */
async function windows() {
  document.body.replaceChildren();
  const glop = await glopWith();
  onTestFinished(glop.close);
  const saved = new Map<string, string | undefined>();
  const { comment } = does;
  const commenting = vi.spyOn(does, 'comment');
  onTestFinished(() => commenting.mockRestore());
  const { port, calls, end } = await glop.start();
  onTestFinished(end);
  commenting.mockImplementation(async (here, question) => {
    const answer = await comment(here, question);
    saved.set(answer.comment.id, answer.comment.text);
    return answer;
  });
  const [one, other] = [open(calls), open(calls)] as const;
  await soon(() => expect(says(one, other)).toEqual(['', '']));
  write(one, 'Hang it higher.');
  await soon(() => expect(says(other)).toEqual(['Hang it higher.']));
  return { one, other, saved, calls, end, commenting, back: async () => onTestFinished((await glop.start(port)).end) };
}

test('a comment that two windows send at once is saved once', async () => {
  const { one, other, saved, commenting } = await windows();
  enter(one);
  enter(other);
  await soon(() => expect(says(one, other)).toEqual(['', '']));
  expect(commenting).toHaveBeenCalledTimes(2);
  expect([...saved.values()]).toEqual(['Hang it higher.']);
});

test('what was saved is in no box any more when nobody heard of it, and what was written since stays', async () => {
  const { one, other, saved, calls, end, commenting, back } = await windows();
  enter(one);
  await soon(() => expect(commenting).toHaveBeenCalled());
  end();
  write(other, 'Hang it higher. And turn it.');
  await back();
  const third = open(calls);
  await soon(() => expect(new Set(says(one, other, third))).toEqual(new Set(['Hang it higher. And turn it.'])));
  expect([...saved.values()]).toEqual(['Hang it higher.']);
});

test('of different words that two windows wrote while glop was away, only those that were not sent are left', async () => {
  const { one, other, saved, end, back } = await windows();
  end();
  write(one, 'From here');
  enter(one);
  write(other, 'From there');
  await back();
  await soon(() => expect([...saved.values()]).toEqual(['From here']));
  await soon(() => expect(says(one, other)).toEqual(['From there', 'From there']));
});
