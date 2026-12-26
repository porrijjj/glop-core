/** Opens the page of a project, and starts a glop that answers it when there is none. */
import { closeSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { isNewerThan, servingOn, spawn } from '#backend/calls/at-home.ts';
import { Refused } from '#backend/calls/refusal.ts';
import { type Answered, tell } from './tell.ts';

const LOG = '.glop/serve.log';
/** For how long somebody waits until it has started. */
const PATIENCE = 15_000;
const PAUSE = 100;

type Asks = Parameters<typeof tell> extends [unknown, ...infer Rest] ? Rest : never;

/** Asks again until it has started. It can have gone to another port. None when it takes too long. */
export async function onceStarted(home: string, ...asks: Asks): Promise<Answered | undefined> {
  const end = performance.now() + PATIENCE;
  while (performance.now() < end) {
    const answer = await tell(servingOn(home), ...asks);
    if (answer) return answer;
    await pause(PAUSE);
  }
  return undefined;
}

/** An address that lets one browser in, once. Without a folder it is that of no project. `start` starts a glop that goes on by itself. */
export async function addressFor(home: string, folder: string | undefined, start: () => void): Promise<string> {
  const serving = servingOn(home);
  const known = await tell(serving, 'open', { folder });
  const isOld = known !== undefined && isNewerThan(known.version);
  if (isOld) await tell(serving, 'end');
  if (!known || isOld) start();
  const answer = known && !isOld ? known : await onceStarted(home, 'open', { folder });
  if (!answer)
    throw new Refused(`Could not open the dashboard because glop failed to start. See ${join(home, LOG)} for details`);
  const { address, refused } = answer;
  if (address === undefined) throw new Refused(refused ?? 'Could not open the dashboard');
  return address;
}

/** Starts `glop serve` apart from this one. What goes wrong there is in a file, from its last start on. `script` is the command. */
export function startServing(home: string, script = process.argv[1] ?? ''): void {
  const log = openSync(join(home, LOG), 'w');
  // From the home folder, or nobody could move or delete the one somebody is in
  spawn(process.execPath, [...process.execArgv, script, 'serve'], {
    cwd: home,
    // The app brings no Node of its own, but runs a script like one with this
    env: process.versions['electron'] === undefined ? process.env : { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    detached: true,
    stdio: ['ignore', log, log],
    windowsHide: true,
  }).unref();
  closeSync(log);
}

/** What opens an address in the browser somebody uses, on each system. */
const OPENS: Readonly<Record<string, readonly [string, ...string[]]>> = {
  win32: ['rundll32', 'url.dll,FileProtocolHandler'],
  darwin: ['open'],
};

/** Gives whether there was a browser. */
export function browse(address: string): Promise<boolean> {
  const [program, ...before] = OPENS[process.platform] ?? ['xdg-open'];
  const { promise, resolve } = Promise.withResolvers<boolean>();
  spawn(program, [...before, address], { stdio: 'ignore' })
    .on('error', () => {
      resolve(false);
    })
    .on('exit', (code) => {
      resolve(code === 0);
    });
  return promise;
}
