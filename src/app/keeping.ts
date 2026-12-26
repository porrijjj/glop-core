/** Keeps a glop running for as long as the app is open. Without one, nothing keeps what somebody writes. */
import { join } from 'node:path';
import { app } from 'electron';
import { servingOn } from '#backend/calls/at-home.ts';
import { onceStarted, startServing } from '#ways/open.ts';
import { tell } from '#ways/tell.ts';

/** One that is gone again within this long would only go on doing so. */
const SOON = 10_000;

export class Keeper {
  readonly #home: string;
  #last = -SOON;
  #isWatching = false;
  #isLeaving = false;
  #isThere = false;

  constructor(home: string) {
    this.#home = home;
    app.once('will-quit', () => {
      this.#isLeaving = true;
    });
  }

  start = (): void => startServing(this.#home, join(import.meta.dirname, '../command/glop.mjs'));

  /** Whether there is one, as far as anybody knows. */
  get isThere(): boolean {
    return this.#isThere;
  }

  /** Starts one unless there is one already, and keeps it running. Gives whether it answers. */
  async bring(): Promise<boolean> {
    try {
      const isThere = (await tell(servingOn(this.#home), 'find')) !== undefined;
      if (!isThere) this.start();
      if (!isThere && !(await onceStarted(this.#home, 'find'))) return false;
      void this.watch();
      return true;
    } catch {
      return false; // such as when nobody can write into its folder
    }
  }

  /** From when there is one. When it can't bring it back, the page says that glop isn't running, and somebody has to load that again. */
  async watch(): Promise<void> {
    if (this.#isWatching) return;
    this.#isWatching = true;
    try {
      while ((await this.#next()) && (await this.bring()));
    } catch {
      // Nobody can read any more where it is
    } finally {
      this.#isWatching = false;
      this.#isThere = false;
    }
  }

  /** Waits until it has ended. Gives whether there should be another one. */
  async #next(): Promise<boolean> {
    this.#isThere = true;
    const isMeant = (await tell(servingOn(this.#home), 'wait', {}, Infinity)) !== undefined;
    this.#isThere = false;
    if (this.#isLeaving) return false;
    if (isMeant) {
      await onceStarted(this.#home, 'find'); // by whoever ended it
      return true;
    }
    const before = this.#last;
    this.#last = performance.now();
    return this.#last - before > SOON;
  }
}
