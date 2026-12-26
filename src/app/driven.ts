/** Drives the packed app from outside, for its test. Its window never shows, and it opens nothing else on this computer. */
import { once } from 'node:events';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { text } from 'node:stream/consumers';
import { z } from 'zod';
import { servingOn, spawn } from '#backend/calls/at-home.ts';

const { platform, env } = process;
const packed = join(import.meta.dirname, '../../dist/app/win-unpacked');
export const program = join(packed, 'glop.exe');

/** As if somebody has only this app: no Node, and nothing of ours. */
const envOf = (home: string) => ({
  SystemRoot: env['SystemRoot'],
  TEMP: env['TEMP'],
  DISPLAY: env['DISPLAY'],
  PATH: join(env['SystemRoot'] ?? '/usr', platform === 'win32' ? 'System32' : 'bin'),
  HOME: home,
  USERPROFILE: home,
  APPDATA: home,
  LOCALAPPDATA: home,
  GLOP_HOME: home,
});

/** How a program ended. */
function exitOf(child: ReturnType<typeof spawn>): Promise<number | null> {
  const { promise, resolve } = Promise.withResolvers<number | null>();
  child.on('exit', resolve);
  return promise;
}

/** Runs a command as somebody does in a terminal. */
export async function command(home: string, folder: string, ...argv: string[]): Promise<void> {
  const child = spawn(join(packed, 'bin/glop.exe'), argv, { cwd: folder, env: envOf(home), stdio: 'ignore' });
  const code = await exitOf(child);
  if (code !== 0) throw new Error(`glop ${argv.join(' ')} ended with ${code}`);
}

/** Ends the glop behind the app as if it had crashed. */
export async function crash(home: string): Promise<void> {
  const at = `127.0.0.1:${servingOn(home).port} `;
  const { stdout } = spawn('netstat', ['-ano', '-p', 'tcp'], { stdio: ['ignore', 'pipe', 'ignore'] });
  const all = (await text(stdout)).split('\n');
  const own = all.find((line) => line.includes(at) && line.includes('LISTENING'));
  process.kill(Number(own?.trim().split(/\s+/u).at(-1)));
}

const answered = z.object({
  result: z.object({ result: z.object({ value: z.unknown().optional() }), exceptionDetails: z.unknown().optional() }),
});

/** For how long it waits until the app has started. */
const PATIENCE = 15_000;
const PAUSE = 50;

/** What replaces everything that would show or open something. */
const ASIDE = `
  globalThis.electron = require('electron');
  globalThis.opened = [];
  globalThis.shown = [];
  electron.shell.showItemInFolder = (path) => { shown.push(path); };
  electron.shell.openExternal = async (address) => { opened.push(address); };
  electron.dialog.showOpenDialog = async () => ({ filePaths: [globalThis.chosen] });
  globalThis.inPage = (code) => electron.BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(code, true);
  true`;

/** What its main process is driven through. It says itself where that is. */
async function watching(said: NodeJS.ReadableStream): Promise<WebSocket> {
  const { promise, resolve } = Promise.withResolvers<string>();
  createInterface(said).on('line', (line) => {
    const [address] = /ws:\S+/u.exec(line) ?? [];
    if (address !== undefined) resolve(address);
  });
  const socket = new WebSocket(await promise);
  await once(socket, 'open');
  return socket;
}

/** Starts it. `run` runs code in its main process, where `inPage` runs some in the page. */
export async function start(home: string, folder: string) {
  const argv = ['--hidden', '--disable-gpu', '--project', folder];
  const child = spawn(program, ['--inspect=0', ...argv], {
    cwd: home, // where there is no other package that is called electron
    env: envOf(home),
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  const over = exitOf(child);
  const socket = await watching(child.stderr);
  const run = async (expression: string): Promise<unknown> => {
    const params = { expression, awaitPromise: true, returnByValue: true, includeCommandLineAPI: true };
    const { promise: said, resolve: hear } = Promise.withResolvers<unknown>();
    socket.addEventListener('message', ({ data }) => hear(data), { once: true });
    socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params }));
    const { result } = answered.parse(JSON.parse(String(await said)));
    if (result.exceptionDetails !== undefined) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  /** Starts it once more, and gives how that one ended. */
  const again = () => exitOf(spawn(program, argv, { env: envOf(home), stdio: 'ignore' }));
  /** As the installer does. */
  const quit = async () => {
    socket.close(); // it waits for whoever watches it
    await exitOf(spawn(program, ['--quit'], { env: envOf(home), stdio: 'ignore' }));
    return over;
  };
  const end = async () => {
    socket.close();
    child.kill();
    await over;
  };
  // It listens before Electron itself has started
  const last = performance.now() + PATIENCE;
  for (;;)
    try {
      await run(ASIDE);
      return { run, again, quit, end };
    } catch (error) {
      if (performance.now() > last) {
        await end();
        throw error;
      }
      await new Promise((done) => {
        setTimeout(done, PAUSE);
      });
    }
}
