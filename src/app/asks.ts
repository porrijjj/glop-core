/** What the page can ask the window for. Only the page of glop itself may, and nothing that is shown in it. */
import { resolve } from 'node:path';
import { type BrowserWindow, ipcMain, shell } from 'electron';
import { servingOn } from '#backend/calls/at-home.ts';
import { tell } from '#ways/tell.ts';
import { CHOOSE, SHOW } from './bridge.ts';
import { choosing } from './choose.ts';
import { isPage } from './ours.ts';

export function letAsk(home: string, window: BrowserWindow): void {
  const answer = (channel: string, does: (asked: unknown) => Promise<unknown>) => {
    ipcMain.handle(channel, ({ senderFrame: frame }, asked: unknown) => (isPage(home, frame) ? does(asked) : null));
  };
  answer(CHOOSE, choosing(home, window));
  // glop finds the file, so the page only ever names an address that it has
  answer(SHOW, async (at) => {
    const told = typeof at === 'string' ? await tell(servingOn(home), 'find', { at }) : undefined;
    if (told?.file !== undefined) shell.showItemInFolder(resolve(told.file));
  });
}
