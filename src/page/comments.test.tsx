// @vitest-environment happy-dom
import { expect, onTestFinished, test, vi } from 'vitest';
import { does, EXAMPLE, glopWith } from '#page/testing/glop.ts';
import { soon } from '#page/testing/soon.ts';
import { openPage } from './open.tsx';

/** Loads the page anew at a record. Gives back how to close it. */
function open(calls: string) {
  location.hash = `#/tasks/all?over=record/${EXAMPLE.lanterns}`;
  const page = document.createElement('div');
  document.body.replaceChildren(page);
  return openPage(page, calls);
}

const box = () => document.querySelector<HTMLTextAreaElement>('dialog textarea');
/** React only hears of a value that the browser itself has set. */
function write(text: string) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(box(), text);
  box()?.dispatchEvent(new Event('input', { bubbles: true }));
}
const enter = () => box()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

test('a comment has the ID it had when only the answer was lost, also after the page is loaded again', async () => {
  const glop = await glopWith();
  onTestFinished(glop.close);
  const { comment } = does;
  const ids: unknown[] = [];
  const commenting = vi.spyOn(does, 'comment');
  onTestFinished(() => commenting.mockRestore());
  const { port, calls, end } = await glop.start();
  commenting.mockImplementation((here, question) => {
    ids.push(question.id);
    end();
    return comment(here, question);
  });
  const close = open(calls);
  await soon(() => expect(box()).not.toBeNull());
  write('Hang it higher.');
  enter();
  await soon(() => expect(document.body.textContent).toContain('Could not reach glop. Try again.'));
  close();

  commenting.mockImplementation((here, question) => {
    ids.push(question.id);
    return comment(here, question);
  });
  onTestFinished((await glop.start(port)).end);
  onTestFinished(open(calls));
  await soon(() => expect(box()?.value).toBe('Hang it higher.'));
  enter();
  await soon(() => expect(box()?.value).toBe(''));
  write('And turn it.');
  enter();
  await soon(() => expect(ids).toHaveLength(3));
  expect(ids).toEqual([ids[0], ids[0], expect.not.stringContaining(String(ids[0]))]);
});
