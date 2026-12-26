/**
 * The `glop` command while we work on it. Which home folder it uses is explained in home.ts.
 *
 *     node scripts/glop.ts find lantern
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Refused } from '#backend/calls/refusal.ts';
import { startServing } from '#ways/open.ts';
import { home } from './home.ts';
import { OWN } from './own.ts';
import { start } from './start.ts';

const page = join(import.meta.dirname, '../dist/page');
const built = join(import.meta.dirname, '../dist/extensions');
await start({
  home,
  page,
  guides: join(import.meta.dirname, '../guides'),
  own: existsSync(built) ? built : OWN, // a browser can only run the built ones
  start: () => {
    if (!existsSync(join(page, 'index.html'))) throw new Refused('The page is not built yet, so run npm run build');
    startServing(home);
  },
});
