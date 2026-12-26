/**
 * Answers the page while we work on it, so that it changes as soon as its code does. `glop open` in a project then uses this
 * one. It has the same home folder as that command, see home.ts.
 *
 *     npm run serve
 */
import { finding } from '#backend/extensions/file-types.ts';
import { keepServing } from '#ways/keep-serving.ts';
import { home } from './home.ts';
import { own } from './own.ts';
import { page, startVite } from './vite-page.ts';

const glop = await keepServing({ home, finds: finding(home, own), page, rest: Infinity });
if (glop) {
  const endVite = await startVite(glop.server);
  console.log('Now run glop open in a project.');
  await glop.over;
  await endVite();
} else console.log('Another glop is already serving the dashboard, so close the dashboard first, or stop it.');
