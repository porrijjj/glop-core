/** Closes the window and ends the app, but only once glop has what somebody wrote in it. */
import { setTimeout as pause } from 'node:timers/promises';
import { app, type BrowserWindow } from 'electron';
import { servingOn } from '#backend/calls/at-home.ts';
import { tell } from '#ways/tell.ts';
import type { Keeper } from './keeping.ts';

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

/** For how long a window that somebody closed tries to have everything kept. */
const LONGEST = 15_000;
const PAUSE = 100;

/** The page doesn't want to go while glop doesn't have what somebody wrote there. */
export function closeOnceKept(window: BrowserWindow, glop: Keeper): void {
  let isClosing = false;
  let isTrying = false;

  async function tryAgain(): Promise<void> {
    isTrying = true;
    const last = performance.now() + LONGEST;
    void glop.bring();
    while (!window.isDestroyed() && performance.now() < last) {
      window.close();
      await pause(PAUSE);
    }
    isTrying = false;
  }

  window.on('close', () => {
    isClosing = true;
  });
  window.webContents.on('will-prevent-unload', (event) => {
    if (isClosing) {
      isClosing = false;
      if (!isTrying) void tryAgain();
    } else if (glop.isThere) event.preventDefault(); // it is only loaded again, and hands over what it has
  });
}

/** What the app that runs gets from another one that was started. */
export interface Given {
  readonly named?: string | undefined;
  readonly quits?: boolean | undefined;
}

/** For how long the other window can take to save what somebody is writing. */
const LONG = 20_000;

/** Closes the app that runs and the glop behind it, for the installer. */
export async function quitOthers(home: string): Promise<void> {
  const last = performance.now() + LONG;
  // Only one can have this, so once we do, the other one is gone
  while (!app.requestSingleInstanceLock({ quits: true } satisfies Given)) {
    if (performance.now() > last) return;
    await pause(PAUSE);
  }
  await tell(servingOn(home), 'end');
}
