/** A file in the own folder of somebody on this computer that holds a list. */
import { z } from 'zod';
import { AtHome } from './at-home.ts';
import { saved } from './json.ts';

/** The file has it under `called`. */
export class ListAtHome<Of> {
  readonly #file: AtHome<Readonly<Record<string, readonly Of[]>>>;
  readonly #called: string;

  constructor(name: string, called: string, number: number, one: z.ZodType<Of>) {
    this.#file = new AtHome(name, saved(number, z.strictObject({ [called]: z.array(one) })));
    this.#called = called;
  }

  read = (home: string): readonly Of[] => this.#file.read(home)?.[this.#called] ?? [];

  tried(home: string): { readonly saved: readonly Of[]; readonly why?: string } {
    const { saved: all, ...rest } = this.#file.tried(home);
    return { saved: all?.[this.#called] ?? [], ...rest };
  }

  changed = (home: string): number => this.#file.changed(home);

  change(home: string, work: (before: readonly Of[]) => readonly Of[]): void {
    this.#file.change(home, (all) => ({ [this.#called]: work(all?.[this.#called] ?? []) }));
  }
}
