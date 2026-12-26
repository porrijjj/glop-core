/**
 * The folder of whoever uses this computer, for what glop keeps and writes there, such as the extensions you install and the
 * skills for agents. Only an installed glop uses the real one. Any other is still being worked on and has its own in its
 * checkout, so it never changes what somebody really uses. GLOP_HOME names another one.
 */
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { checkout, commit } from './made.ts';

const named = process.env['GLOP_HOME'] ?? '';

function ours(): string {
  const folder = join(checkout, '.home');
  mkdirSync(folder, { recursive: true });
  return folder;
}

const usual = () => (commit === undefined ? ours() : homedir());
export const home = named === '' ? usual() : resolve(named);
// A glop that is started from here can be in another folder
if (named !== '') process.env['GLOP_HOME'] = home;
