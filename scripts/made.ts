/** Which glop this is. The build writes it into what it makes, and nothing says it while the code runs as it is. */
import { join } from 'node:path';

/** By this name the system knows the app. It has to stay, or a new one is installed beside the old one. */
export const APP = 'io.github.porrijjj.glop';

interface Made {
  readonly COMMIT?: string;
  readonly CHECKOUT?: string;
}

/** What an installed glop was made from. None in one that somebody still works on. */
export const commit = (globalThis as Made).COMMIT;
/** The folder of the code that somebody works on. */
export const checkout = (globalThis as Made).CHECKOUT ?? join(import.meta.dirname, '..');

/** For Vite. Only one that gets installed has a commit, and that one names no folder of this computer. */
export const madeFrom = (from?: string) => ({
  define: {
    'globalThis.COMMIT': JSON.stringify(from) ?? 'undefined',
    'globalThis.CHECKOUT': from === undefined ? JSON.stringify(checkout) : 'undefined',
  },
});
