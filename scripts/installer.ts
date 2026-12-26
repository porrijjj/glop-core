/**
 * Makes one file that installs glop on Windows, for whoever starts it and without the rights of an administrator. Whoever has
 * glop already gets this one in its place. It is only made from what is on `main`, so nobody installs unfinished work.
 *
 *     npm run installer
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pack } from './pack.ts';

function git(...words: string[]): string {
  const { status, stdout, stderr } = spawnSync('git', words, {
    cwd: join(import.meta.dirname, '..'),
    encoding: 'utf8',
  });
  if (status !== 0) throw new Error(`git ${words.join(' ')}: ${stderr}`);
  return stdout.trim();
}

if (git('status', '--porcelain') !== '') throw new Error('Some files here are not committed, so commit or remove them');
git('fetch', '--quiet', 'origin', 'main');
if (git('branch', '--remotes', '--contains', 'HEAD', '--list', 'origin/main') === '')
  throw new Error('This commit is not on main, so switch to one that is');
console.log(await pack('installer', git('rev-parse', '--short=7', 'HEAD')));
