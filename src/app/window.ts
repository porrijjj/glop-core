/** The one window, and what the page in it may do. */
import { join } from 'node:path';
import { app, BrowserWindow, nativeTheme, shell } from 'electron';
import { APP, commit } from '#scripts/made.ts';
import { PAGE } from './colors.ts';
import { setMenu } from './menu.ts';
import { isOurs } from './ours.ts';
import { BAR, keepBar } from './title-bar.ts';

/** Opens a website in the browser somebody uses. */
async function openOutside(home: string, address: string): Promise<void> {
  const { protocol } = new URL(address);
  // Any other could start a program
  if (!isOurs(home, address) && (protocol === 'https:' || protocol === 'http:')) await shell.openExternal(address);
}

/** A page that crashes again within this long would only go on doing so. */
const SOON = 10_000;

/** Loads the page again when its process has crashed, or the window would stay empty. */
function keepUp({ webContents: page }: BrowserWindow): void {
  let last = -SOON;
  page.on('render-process-gone', () => {
    const now = performance.now();
    if (now - last > SOON) page.reload();
    last = now;
  });
}

export function makeWindow(home: string): BrowserWindow {
  setMenu();
  // By this Windows knows that it belongs to the shortcuts of the installer
  if (commit !== undefined) app.setAppUserModelId(APP);
  const window = new BrowserWindow({
    name: 'glop', // by which its size and place are remembered
    windowStatePersistence: true,
    title: 'glop',
    width: 1280,
    height: 800,
    show: false,
    backgroundColor: PAGE(), // before there is a page, so that nothing flashes
    ...BAR,
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false, // it would get its words from a website
    },
  });
  window.setMenuBarVisibility(false);
  nativeTheme.on('updated', () => {
    window.setBackgroundColor(PAGE());
  });
  keepBar(window);
  keepUp(window);

  const { webContents: page } = window;
  page.setWindowOpenHandler(({ url }) => {
    void openOutside(home, url);
    return { action: 'deny' };
  });
  page.on('will-navigate', (event) => {
    if (isOurs(home, event.url) && new URL(event.url).pathname === '/') return;
    event.preventDefault();
    void openOutside(home, event.url);
  });
  // The page only ever asks to fill the screen
  page.session.setPermissionRequestHandler((_, permission, answer) => {
    answer(permission === 'fullscreen');
  });
  page.session.setPermissionCheckHandler((_, permission) => permission === 'fullscreen');
  return window;
}
