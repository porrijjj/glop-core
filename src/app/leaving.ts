/** Closes the window and ends the app, but only once glop has what somebody wrote in it. */
import { setTimeout as pause } from 'node:timers/promises';
import { app, type BrowserWindow, dialog, ipcMain } from 'electron';
import { servingOn } from '#backend/calls/at-home.ts';
import { tell } from '#ways/tell.ts';
import { UNKEPT } from './bridge.ts';
import type { Keeper } from './keeping.ts';
import { isPage } from './ours.ts';

/** For how long it waits until glop has heard it. */
const PATIENCE = 1000;

const quit = () => {
  app.quit();
};

/** Tells glop. That one would go on for a while, and nobody could move, delete or replace the folder of the app. */
export function leaveAtEnd(home: string): void {
  app.once('will-quit', (event) => {
    event.preventDefault();
    setTimeout(quit, PATIENCE);
    void tell(servingOn(home), 'leave').finally(quit);
  });
}

const PAUSE = 100;
/** After this long, what glop says about it is no longer from before somebody closed the window. */
const SOON = 2000;
/** For how long it waits for glop to say something. The installer waits a little longer. */
const LONGEST = 17_000;

/** Whether somebody wants to close it although what they wrote there can't be kept. */
async function isMeant(window: BrowserWindow, why: string): Promise<boolean> {
  const { response } = await dialog.showMessageBox(window, {
    type: 'warning',
    message: 'Your comment draft could not be saved',
    detail: why,
    buttons: ['Keep open', 'Close anyway'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  return response === 1;
}

/** The page doesn't want to go while glop doesn't have what somebody wrote there. */
export function closeOnceKept(window: BrowserWindow, home: string, glop: Keeper): void {
  let isClosing = false;
  let isTrying = false;
  let said: string | undefined;

  /** Tries until it is closed, or gives why it can't be. */
  async function close(): Promise<string | undefined> {
    const began = performance.now();
    let isBack: boolean | undefined;
    const bring = async () => {
      isBack = await glop.bring();
    };
    void bring();
    while (!window.isDestroyed()) {
      const time = performance.now() - began;
      if (isBack === false) return 'glop stopped running and could not be restarted';
      if (time > SOON && said !== undefined) return said;
      if (time > LONGEST) return 'glop is not responding';
      window.close();
      await pause(PAUSE);
    }
    return undefined;
  }

  async function tryAgain(): Promise<void> {
    const why = await close();
    if (why !== undefined && (await isMeant(window, why))) window.destroy(); // without asking the page
  }

  ipcMain.on(UNKEPT, ({ senderFrame }, why: unknown) => {
    if (isPage(home, senderFrame)) said = typeof why === 'string' ? why : undefined;
  });
  window.on('close', () => {
    isClosing = true;
  });
  window.webContents.on('will-prevent-unload', (event) => {
    if (!isClosing) {
      if (glop.isThere) event.preventDefault(); // it is only loaded again, and hands over what it has
      return;
    }
    isClosing = false;
    if (isTrying) return;
    isTrying = true;
    void tryAgain().finally(() => {
      isTrying = false;
    });
  });
}

/** What the app that runs gets from another one that was started. */
export interface Given {
  readonly named?: string | undefined;
  /** The process that wants it to close. It says so again and again, since an app that only starts doesn't hear it. */
  readonly quits?: number | undefined;
}

/** For how long the other window can take to save what somebody is writing. */
const LONG = 20_000;

/** Closes the app that runs and the glop behind it, for the installer. */
export async function quitOthers(home: string): Promise<void> {
  const last = performance.now() + LONG;
  // Only one can have this, so once we do, the other one is gone
  while (!app.requestSingleInstanceLock({ quits: process.pid } satisfies Given)) {
    if (performance.now() > last) return;
    await pause(PAUSE);
  }
  await tell(servingOn(home), 'end');
}
