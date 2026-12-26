/** Shows glop in the window, and says why when that doesn't work. */
import { type BrowserWindow, dialog } from 'electron';
import { isProject, knownOn } from '#backend/calls/at-home.ts';
import { refusalIn } from '#backend/calls/refusal.ts';
import { addressFor } from '#ways/open.ts';
import type { Keeper } from './keeping.ts';

/** Chromium's code for an address where nobody answers. */
const NOBODY = -102;

/** The project somebody opened last. None when none of them is there any more. */
const lastOn = (home: string) => knownOn(home).saved.find(({ folder }) => isProject(folder))?.folder;

/** Gives what opens the project in a folder, or the last one without it. `glop` starts one when there is none, and keeps it running. */
export function shownBy(window: BrowserWindow, home: string, glop: Keeper) {
  const show = async (named?: string): Promise<void> => {
    try {
      const address = await addressFor(home, named ?? lastOn(home), glop.start);
      void glop.watch();
      // It sends the window on at once, which counts as a failure of the first address
      await window.loadURL(address).catch(() => {});
    } catch (error) {
      if (window.isDestroyed()) return;
      const why = refusalIn(error) ?? String(error);
      await dialog.showMessageBox(window, { type: 'error', message: why });
      if (window.webContents.getURL() !== '') return;
      if (named === undefined) window.close();
      else await show();
    }
  };
  // glop has ended since, and somebody loads the page again
  window.webContents.on('did-fail-load', (_, code, _why, _address, isWhole) => {
    if (isWhole && code === NOBODY) void show();
  });
  return show;
}
