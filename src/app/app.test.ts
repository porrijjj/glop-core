/** The packed app, which `npm run app` makes. `npm run check` leaves this out, since not everybody has that. */
import { closeSync, globSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { servingOn } from '#backend/calls/at-home.ts';
import { tell } from '#ways/tell.ts';
import { command, crash, program, start } from './driven.ts';

const home = mkdtempSync(join(tmpdir(), 'glop-'));
const [project, other] = [join(home, 'Bakery'), join(home, 'Pier')];
afterAll(async () => {
  await tell(servingOn(home), 'end');
  rmSync(home, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
});

test('somebody who has only the app sees a project, in one window that nothing else gets into', async () => {
  for (const folder of [project, other]) mkdirSync(folder);
  await command(home, home, 'you', 'Ann');
  await command(home, project, 'init', 'Bakery');
  await command(home, project, 'add', 'task', 'Bake bread', '--requested-by', 'Ann');
  writeFileSync(join(project, 'Rye bröd.txt'), 'Rye');
  await command(home, project, 'comment', 'Bake bread', 'Like this', '--by', 'Ann', '--files', 'Rye bröd.txt');
  const { run, again, end } = await start(home, project);
  try {
    const page = (code: string) => run(`inPage(${JSON.stringify(code)})`);
    await expect.poll(() => page('document.body.innerText')).toContain('Bake bread');
    const address = await page('location.href');
    const high = `[navigator.windowControlsOverlay.getTitlebarAreaRect(), document.querySelector('header').getBoundingClientRect()]`;
    expect(await page(`${high}.map(({ height }) => height).join()`), 'the buttons of the window and the header').toBe(
      '55,55',
    );
    expect(await page('[typeof require, typeof process, ...Object.keys(glop)]')).toEqual([
      'undefined',
      'undefined',
      'chooseFolder',
      'showInFolder',
      'unkept',
    ]);

    await page(`for (const target of ['_blank', '']) {
      const link = Object.assign(document.createElement('a'), { href: 'https://example.com/' + target, target });
      document.body.append(link);
      link.click();
    }`);
    await expect.poll(() => run('opened')).toEqual(['https://example.com/_blank', 'https://example.com/']);
    await run(`globalThis.chosen = ${JSON.stringify(other)}`);
    expect(await page('glop.chooseFolder().then(({ folder }) => folder)')).toBe(other);

    const [listed = ''] = globSync('glop/tasks/**/Rye bröd.txt', { cwd: project });
    const at = new URL(String(address)).searchParams.get('project');
    for (const path of ['glop/project.json', listed.replaceAll('\\', '/')])
      await page(`glop.showInFolder(${JSON.stringify(encodeURI(`/files/${at}/${path}`))})`);
    expect(await run('shown')).toEqual([join(project, listed)]);

    expect(await again()).toBe(0);
    expect(await run('electron.BrowserWindow.getAllWindows().length')).toBe(1);
    expect(await page('location.href')).toBe(address);
    expect(address).toContain(`project=${basename(project)}`);
  } finally {
    await end();
  }
});

test('the installer can close it and glop, and what somebody was writing is kept, also when glop has just crashed', async () => {
  const { run, quit, end } = await start(home, project);
  const page = (code: string) => run(`inPage(${JSON.stringify(code)})`);
  const link = `[...document.links].find((one) => one.textContent.includes('Bake bread'))`;
  const box = `document.querySelector('textarea')`;
  try {
    await expect.poll(() => page(`${link} !== undefined`)).toBe(true);
    await page(`${link}.click()`);
    await expect.poll(() => page(`${box} !== null`)).toBe(true);
    await crash(home);
    // With no time left until it closes
    await expect
      .poll(() => page(`${box}.focus(); document.execCommand('insertText', false, 'It rose twice.')`))
      .toBe(true);
    expect(await quit()).toBe(0);
    expect(readFileSync(join(home, '.glop/drafts.json'), 'utf8')).toContain('It rose twice.');
    // Windows refuses this for as long as any of it runs
    await expect.poll(() => closeSync(openSync(program, 'a')), { timeout: 5000 }).toBeUndefined();
  } finally {
    await end();
  }
});

test('a link of glop opens in the window however somebody presses it, and a page that crashed comes back', async () => {
  const { run, end } = await start(home, project);
  const page = (code: string) => run(`inPage(${JSON.stringify(code)})`);
  const link = `[...document.links].find((one) => one.textContent.includes('Bake bread'))`;
  try {
    await expect.poll(() => page(`${link} !== undefined`)).toBe(true);
    const address = await page('location.href');
    for (const how of [`'click', { ctrlKey: true`, `'auxclick', { button: 1`]) {
      await page(`${link}.dispatchEvent(new MouseEvent(${how}, bubbles: true, cancelable: true }))`);
      await expect.poll(() => page('location.href')).not.toBe(address);
      await page('history.back()');
      await expect.poll(() => page(`${link} !== undefined && location.href`)).toBe(address);
    }
    expect(await run('opened')).toEqual([]);

    const contents = 'electron.BrowserWindow.getAllWindows()[0].webContents';
    await run(`new Promise((done) => {
      ${contents}.once('did-finish-load', () => done(true));
      ${contents}.forcefullyCrashRenderer();
    })`);
    await expect.poll(() => page(`${link} !== undefined && location.href`)).toBe(address);
  } finally {
    await end();
  }
});
