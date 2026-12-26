/** Where somebody typed a command, and what that can use there. */
import type { extensionsIn } from '#backend/calls/installed.ts';
import type { run } from '#ways/run.ts';

/** What a command can start beside itself. */
interface Programs {
  /** The folder with the built page. */
  readonly page: string;
  /** Starts a glop that answers the page and goes on by itself. */
  readonly start: () => void;
  /** Opens an address in the browser somebody uses. Gives whether there was one. */
  readonly browse: (address: string) => Promise<boolean>;
}

/** Where somebody typed it. */
export interface Terminal {
  readonly folder: string;
  readonly home: string;
  /** What this glop was made from, once it is installed. */
  readonly commit?: string | undefined;
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Reads the text that comes in. */
  readonly input: () => string;
  /** Says something before there is an answer. */
  readonly tell: (line: string) => void;
  /** Gets a file from a website, unless it is larger than `most`. */
  readonly get: (address: string, most: number) => Promise<Buffer>;
  readonly run: typeof run;
  readonly programs: Programs;
  /** The folder of the guides that glop brings. */
  readonly guides: string;
  /** The extensions that come with it. */
  readonly own: ReturnType<typeof extensionsIn>;
}
