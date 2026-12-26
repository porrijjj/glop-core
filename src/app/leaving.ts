/** Ends the app, and tells glop. That one would go on for a while, and nobody could move, delete or replace the folder of the app. */
import { setTimeout as pause } from 'node:timers/promises';
import { app } from 'electron';
import { servingOn } from '#backend/calls/at-home.ts';
import { tell } from '#ways/tell.ts';

/** For how long it waits until glop has heard it. */
const PATIENCE = 1000;

const quit = () => {
  app.quit();
};

export function leaveAtEnd(home: string): void {
  app.once('will-quit', (event) => {
    event.preventDefault();
    setTimeout(quit, PATIENCE);
    void tell(servingOn(home), 'leave').finally(quit);
  });
}

/** What the app that runs gets from another one that was started. */
export interface Given {
  readonly named?: string | undefined;
  readonly quits?: boolean | undefined;
}

/** For how long the other window can take to save what somebody is writing. */
const LONG = 20_000;
const PAUSE = 100;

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
