/** What glop remembers for somebody on this computer, whatever the project. It is in their own folder, and nobody else can read it. */
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { z } from 'zod';
import { type Format, read, Unreadable, written } from './json.ts';
import { folderFor, locked, PATIENCE } from './lock.ts';
import { MADE } from './places.ts';
import { moveTo } from './saving.ts';

export class AtHome<Of> {
  readonly #name: string;
  readonly #format: Format<Of>;

  constructor(name: string, format: z.ZodType<Of>) {
    this.#name = name;
    this.#format = { says: format };
  }

  /** `home` is the folder of whoever uses this computer. A file that nobody can read is refused, or it would be written over. */
  read(home: string): Of | undefined {
    const file = join(home, MADE, this.#name);
    if (!existsSync(file)) return undefined;
    try {
      return read(this.#format, readFileSync(file, 'utf8'), () => {});
    } catch (error) {
      const why = error instanceof Unreadable ? error.message.replaceAll('\n', ', ') : String(error);
      throw new Unreadable(`Could not read ${file}: ${why}. Fix it or delete it to start fresh`, { cause: error });
    }
  }

  /** Another time after each change, also when it says the same again. */
  changed = (home: string): number => statSync(join(home, MADE, this.#name), { throwIfNoEntry: false })?.mtimeMs ?? 0;

  /** Remembers what `work` makes of what was there before. */
  change<Now extends Of>(home: string, work: (before: Of | undefined) => Now): Now {
    const save = () => {
      const now = work(this.read(home));
      const draft = join(folderFor(home), `${this.#name}.new`);
      writeFileSync(draft, written(this.#format, now), { flush: true, mode: 0o600 });
      moveTo(draft, join(home, MADE, this.#name));
      return now;
    };
    // Somebody can have a project in the same folder, and glop can be busy saving that one
    return locked(home, save, PATIENCE, 'home');
  }
}
