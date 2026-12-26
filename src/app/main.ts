/**
 * The app: a window of its own for the page. To glop it is one more browser, so it uses the glop that is running or starts
 * the same one as `glop open`, and both can be used side by side.
 *
 *     glop.exe --project FOLDER
 *
 * `--hidden` never shows the window, for tests. `--quit` closes the one that runs and shows nothing.
 */
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { app } from 'electron';
import { home } from '#scripts/home.ts';
import { startServing } from '#ways/open.ts';
import { letAsk } from './asks.ts';
import { type Given, leaveAtEnd, quitOthers } from './leaving.ts';
import { letMove } from './moves.ts';
import { shownBy } from './shown.ts';
import { makeWindow } from './window.ts';

const starts = () => {
  startServing(home, join(import.meta.dirname, '../command/glop.mjs'));
};

const { project, hidden, quit } = parseArgs({
  args: process.argv.slice(1),
  options: { project: { type: 'string' }, hidden: { type: 'boolean' }, quit: { type: 'boolean' } },
  strict: false, // there can be some for Electron itself
}).values;
const named = typeof project === 'string' ? resolve(project) : undefined;

function begin(): void {
  const window = makeWindow(home);
  letAsk(home, window);
  letMove(window);
  leaveAtEnd(home);
  const show = shownBy(window, home, starts);
  app.on('window-all-closed', () => {
    app.quit();
  });
  // Somebody started it again. What that one was given comes with it
  app.on('second-instance', (_, _argv, _folder, given) => {
    const { named: other, quits } = (given ?? {}) as Given;
    if (quits === true) {
      app.quit();
      return;
    }
    if (other !== undefined) void show(other);
    if (window.isMinimized()) window.restore();
    if (hidden !== true) window.focus();
  });
  if (hidden !== true) window.show();
  void show(named);
}

app.setPath('userData', join(home, '.glop/app'));
if (quit === true) {
  await quitOthers(home);
  app.quit();
} else if (app.requestSingleInstanceLock({ named } satisfies Given)) app.once('ready', begin); // which is only once this file has run
else app.quit();
