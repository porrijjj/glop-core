/** The saved files of a project, each only opened when it changed. */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tooEarly } from '#backend/files/clock.ts';
import { whyOther } from '#backend/files/generation.ts';
import { type Files, inOrder, look, type Mark } from '#backend/files/look.ts';
import * as places from '#backend/files/places.ts';
import type { Problem } from '#backend/files/problems.ts';
import type { Database, Steps } from './database.ts';
import { isSame } from './media.ts';
import { Refused } from './refused.ts';

/** What tells whether an event was corrected. One from the future is another one once its time has come. */
function markOf(root: string, place: string): Mark | undefined {
  const file = statSync(join(root, place), { throwIfNoEntry: false });
  const at = places.eventNamed(place)?.at;
  return file && { size: at && tooEarly(at) !== undefined ? 0 : file.size, changed: file.mtimeMs };
}

/** None when nobody can open it right now. */
function textAt(file: string): string | undefined {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}

/** Forgets the text of each event that says something else now, given the size and date of all. Whoever takes them in next reads it again. */
export function* compared(db: Database, root: string, events: ReadonlyMap<string, Mark>): Steps<void> {
  const before = new Map(
    db
      .all<[string, number, number]>('select place, size, changed from compared')
      .map(([place, size, changed]) => [place, { size, changed }]),
  );
  for (const place of before.keys()) if (!events.has(place)) db.run('delete from compared where place = ?', place);
  for (const [place, mark] of events) {
    if (isSame(before.get(place), mark)) continue;
    const kept = db.one('select text from texts where place = ?', place);
    if (typeof kept === 'string' && kept !== textAt(join(root, place)))
      db.run('update texts set size = -1, text = null where place = ?', place); // no file is like this
    db.run('insert or replace into compared values (?, ?, ?)', place, mark.size, mark.changed);
    yield 0;
  }
}

export class Texts implements Files {
  readonly places: Map<string, Mark>;
  readonly shut: ReadonlyMap<string, string>;
  /** Those that are new, gone or other files than the last time. */
  readonly changed: ReadonlySet<string>;
  readonly #root: string;
  readonly #db: Database;
  readonly #read = new Set<string>();
  readonly #failed = new Set<string>();

  /** Of what nobody can look into now, everything stays as it was the last time. */
  constructor(root: string, db: Database, { files, shut } = look(root)) {
    this.#root = root;
    this.#db = db;
    this.shut = shut;
    const before = new Map(
      db
        .all<[string, number, number]>('select place, size, changed from texts')
        .map(([place, size, changed]) => [place, { size, changed }]),
    );
    const folders = [...shut.keys()];
    const kept = [...before].filter(
      ([place]) => !files.has(place) && folders.some((folder) => places.isIn(place, folder)),
    );
    this.places = new Map(kept.length > 0 ? inOrder([...files, ...kept]) : files);
    for (const [place, mark] of before) {
      const now = this.places.get(place);
      if (!now || !places.isEvent(place) || isSame(mark, now)) continue;
      this.places.set(place, markOf(root, place) ?? now); // it had a problem, see `doubt`, or says something else than before
    }
    this.changed = new Set(
      [...before.keys(), ...this.places.keys()].filter((place) => !isSame(before.get(place), this.places.get(place))),
    );
  }

  /** What another glop has saved could be misread. */
  refuseOther(): void {
    const why = whyOther(() => this.text(places.PROJECT));
    if (why !== undefined) throw new Refused(why);
  }

  text = (place: string): string => {
    const mark = this.places.get(place);
    const [kept] = this.#db.all<[string, number, number]>(
      'select text, size, changed from texts where place = ?',
      place,
    );
    if (typeof kept?.[0] === 'string' && isSame(mark, { size: kept[1], changed: kept[2] })) return kept[0];
    try {
      const text = readFileSync(join(this.#root, place), 'utf8');
      if (mark) this.#db.run('insert or replace into texts values (?, ?, ?, ?)', place, mark.size, mark.changed, text);
      this.#read.add(place);
      return text;
    } catch (error) {
      this.#failed.add(place);
      throw error;
    }
  };

  /** From now on asks events with a problem for their size and date, since somebody can correct them, or Git finish them. */
  doubt(problems: readonly Problem[]): void {
    for (const { place } of problems)
      if (places.isEvent(place) && this.places.has(place) && !this.#failed.has(place)) this.#ask(place);
  }

  #ask(place: string): void {
    const text = this.text(place);
    const mark = markOf(this.#root, place);
    if (mark && readFileSync(join(this.#root, place), 'utf8') === text) {
      this.places.set(place, mark);
      this.#db.run('update texts set size = ?, changed = ? where place = ?', mark.size, mark.changed, place);
    } else {
      this.#failed.add(place); // it became another one just now
      this.#db.run('delete from texts where place = ?', place);
    }
  }

  /** Says which files something is made from. None while one of them couldn't be read, so that the next look tries again. */
  markOf(files: readonly string[]): string {
    if (files.some((place) => this.#failed.has(place))) return '';
    return files
      .map((place) => {
        const mark = this.places.get(place);
        return `${place} ${mark?.size ?? ''} ${mark?.changed ?? ''}`;
      })
      .join('\n');
  }

  /** What in a folder nobody can look into now. */
  shutIn = (folder: string): string => [...this.shut].filter(([place]) => places.isIn(place, folder)).join('\n');

  /** Whether any of them says something else. One that nobody can read is opened each time, and mostly still says the same. */
  isNews = (): boolean => [...this.changed].some((place) => !this.#failed.has(place));

  /** Remembers which files there were, also those that nobody read. */
  save(): void {
    for (const place of this.changed) {
      const mark = this.places.get(place);
      if (!mark) this.#db.run('delete from texts where place = ?', place);
      else if (!this.#read.has(place) && !this.#failed.has(place))
        this.#db.run('insert or replace into texts values (?, ?, ?, null)', place, mark.size, mark.changed);
    }
  }
}
