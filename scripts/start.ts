/** Does what somebody typed. The built command and the one we work on differ only in what they give this. */
import { readFileSync } from 'node:fs';
import { extensionsIn, finding } from '#backend/calls/installed.ts';
import { command } from '#ways/command.ts';
import { get } from '#ways/get.ts';
import { browse } from '#ways/open.ts';
import { run } from '#ways/run.ts';
import { commit } from './made.ts';

interface Glop {
  /** The folder of whoever uses this computer. */
  readonly home: string;
  /** The folder with the built page. */
  readonly page: string;
  /** The folder of the guides that glop brings. */
  readonly guides: string;
  /** The folder of the extensions that come with it. */
  readonly own: string;
  /** Starts a glop that answers the page and goes on by itself. */
  readonly start: () => void;
}

export async function start({ home, page, guides, own: folder, start: starts }: Glop): Promise<void> {
  const own = extensionsIn(folder);
  const { isFine, code, text } = await command(
    process.argv.slice(2),
    {
      folder: process.cwd(),
      home,
      commit,
      env: process.env,
      input: () => readFileSync(0, 'utf8').trim(),
      tell: (line) => {
        process.stderr.write(`${line}\n`);
      },
      get,
      run,
      programs: { page, start: starts, browse },
      guides,
      own,
    },
    finding(home, own),
  );
  if (text !== '') (isFine ? process.stdout : process.stderr).write(`${text}\n`);
  process.exitCode = code;
}
