// @vitest-environment happy-dom
import { expect, onTestFinished, test } from 'vitest';
import { EXAMPLE, glopWith } from '#page/testing/glop.ts';
import { soon } from '#page/testing/soon.ts';
import { openPage } from './open.tsx';

/** A window with a task in a popup, beside whatever other windows there are. */
function openWindow(calls: string) {
  const page = document.createElement('div');
  document.body.append(page);
  onTestFinished(openPage(page, calls));
  const buttons = () => [...page.querySelectorAll('button')];
  const you = () => page.querySelector('header button')?.getAttribute('aria-label');
  const press = (name: string) =>
    soon(() => {
      const button = buttons().find(({ textContent }) => textContent === name);
      expect(button?.disabled).toBe(false);
      button?.click();
    });
  /** Opens your user, which happy-dom can't do itself. */
  const openYou = async () => {
    await soon(() => expect(you()).toBeDefined());
    const panel = page.querySelector<HTMLElement>('header [popover]');
    const toggle = (newState: string) => panel?.dispatchEvent(Object.assign(new Event('toggle'), { newState }));
    if (panel) panel.hidePopover = () => toggle('closed');
    toggle('open');
  };
  return { page, you, press, openYou, isOpen: () => page.querySelector('header form') !== null };
}

/** React only hears of a value that the browser itself has set. */
function write(box: Element | null, text: string) {
  const kind = box instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(kind.prototype, 'value')?.set?.call(box, text);
  box?.dispatchEvent(new Event('input', { bubbles: true }));
}

async function windows() {
  location.hash = `#/tasks/all?over=record/${EXAMPLE.lanterns}`;
  onTestFinished(() => {
    document.body.replaceChildren();
  });
  const glop = await glopWith();
  onTestFinished(glop.close);
  const { calls, end } = await glop.start();
  onTestFinished(end);
  return { here: openWindow(calls), other: openWindow(calls) };
}

test('your new name shows in every window', async () => {
  const { here, other } = await windows();
  await here.openYou();
  await soon(() => expect(here.isOpen()).toBe(true));
  const name = here.page.querySelector<HTMLInputElement>('header input:not([type])');
  expect(here.you()).toBe(`User, ${name?.value}`);
  write(name, ' Theodora ');
  await here.press('Save');
  await soon(() => expect([here.you(), other.you()]).toEqual(['User, Theodora', 'User, Theodora']));
  expect(here.isOpen()).toBe(false);
});

test('what is written and not sent is in every window of whoever writes it, and nobody else sees it', async () => {
  const { here, other } = await windows();
  const words = () =>
    [here, other].map(({ page }) => page.querySelector<HTMLTextAreaElement>('dialog textarea')?.value);
  const become = async () => {
    await here.openYou();
    await here.press('Switch user');
    here.page.querySelector<HTMLElement>('header [name="person"]')?.click();
    await here.press('Switch');
  };
  await soon(() => expect(words()).toEqual(['', '']));
  write(other.page.querySelector('dialog textarea'), 'Hang it higher.');
  await soon(() => expect(words()).toEqual(['Hang it higher.', 'Hang it higher.']));
  await become();
  await soon(() => expect([here.you(), other.you(), ...words()]).toEqual(['User, Iris', 'User, Iris', '', '']));
  await become();
  await soon(() => expect(words()).toEqual(['Hang it higher.', 'Hang it higher.']));
});
