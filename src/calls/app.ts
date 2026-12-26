/** What the app gives the page beside the calls. In a browser it isn't there, since only the app can reach the system. */
import type { projectId } from './shapes/ids.ts';
import type { z } from 'zod';

export interface App {
  /**
   * Shows the folder dialog of the system. `id` is what `open` and `init` take as the project, and `folder` is only there
   * to be read. None when somebody closes the dialog without choosing.
   */
  readonly chooseFolder: () => Promise<{ readonly id: z.output<typeof projectId>; readonly folder: string } | null>;
  /** Shows a file where it lies, in the file explorer of the system. `url` is where the page gets it. */
  readonly showInFolder: (url: string) => Promise<void>;
  /** Says that glop doesn't have what somebody wrote here, so the window can't close yet. `why` is what glop said about it. */
  readonly unkept: (why?: string) => void;
}

declare global {
  interface Window {
    readonly glop?: App;
  }
}
