import type { WebFrameMain } from 'electron';
import { servingOn } from '#backend/calls/at-home.ts';

/** Whether an address is one of the glop that is running. */
export const isOurs = (home: string, address: string): boolean =>
  URL.parse(address)?.origin === `http://127.0.0.1:${servingOn(home).port}`;

/** Whether it is the page of glop itself, and nothing that is shown in it. It isn't while nobody can read where glop is. */
export function isPage(home: string, frame: WebFrameMain | null): boolean {
  try {
    return frame !== null && frame.parent === null && isOurs(home, frame.origin);
  } catch {
    return false;
  }
}
