/** Lets somebody choose a folder for the page. The page itself never reaches further than what was chosen here. */
import { dirname } from 'node:path';
import { type BrowserWindow, dialog } from 'electron';
import { knownOn, servingOn } from '#backend/calls/at-home.ts';
import { tell } from '#ways/tell.ts';

export function choosing(home: string, window: BrowserWindow) {
  let last: string | undefined;
  return async () => {
    const beside = last ?? knownOn(home).saved[0]?.folder; // projects mostly lie side by side
    const { filePaths } = await dialog.showOpenDialog(window, {
      properties: ['openDirectory', 'createDirectory'],
      ...(beside !== undefined && { defaultPath: dirname(beside) }),
    });
    const [folder] = filePaths;
    if (folder === undefined) return null;
    last = folder;
    const told = await tell(servingOn(home), 'choose', { folder });
    if (told?.id === undefined) return { why: 'glop is not running. Reload the window or reopen the app.' };
    return { id: told.id, folder };
  };
}
