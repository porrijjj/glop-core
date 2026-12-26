/** The saved files as the cache has them, so what is worked out from them fits everything else in it. */
import type { Files, Mark } from '#backend/files/look.ts';
import * as places from '#backend/files/places.ts';
import type { Database } from './database.ts';

type Row = readonly [place: string, size: number, changed: number];

/** The first text after all that begin with a folder. */
const after = (folder: string) => `${folder}0`; // in the order of characters, 0 comes right after /

export class Kept implements Files {
  readonly places: ReadonlyMap<string, Mark>;
  /** What nobody can look into was said when the files were taken in. */
  readonly shut: ReadonlyMap<string, string> = new Map();
  readonly #db: Database;

  private constructor(db: Database, rows: readonly Row[]) {
    this.#db = db;
    this.places = new Map(rows.map(([place, size, changed]) => [place, { size, changed }]));
  }

  text = (place: string): string => {
    const [row] = this.#db.all<[string]>('select text from texts where place = ?', place);
    return row?.[0] ?? '';
  };

  static #between(db: Database, from: string, to: string): Row[] {
    return db.all<[string, number, number]>(
      'select place, size, changed from texts where place > ? and place < ? and text is not null order by place',
      from,
      to,
    );
  }

  /** Those of one record. */
  static of(db: Database, folder: string): Kept {
    return new Kept(db, Kept.#between(db, `${folder}/`, after(folder)));
  }

  /** Those that are about the whole project. */
  static shared(db: Database): Kept {
    const { HOME, recordsIn } = places;
    const [first, second] = [recordsIn('assets'), recordsIn('tasks')];
    return new Kept(db, [
      ...Kept.#between(db, `${HOME}/`, `${first}/`),
      ...Kept.#between(db, after(first), `${second}/`),
      ...Kept.#between(db, after(second), after(HOME)),
    ]);
  }
}

/** Whether something was saved under this ID in the folder of a record. Only the files say so of an edit, which later just shows in its comment. */
export const isSavedAs = (db: Database, folder: string, id: string): boolean =>
  Kept.of(db, folder)
    .places.keys()
    .some((file) => places.eventNamed(file)?.id === id);
