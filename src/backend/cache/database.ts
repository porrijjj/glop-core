/** The only file that knows how the cache is kept. It can be deleted at any time, and is then made again. */
import { rmSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import { markOf, NotOurs } from './ours.ts';

export { isDamaged } from '#backend/files/sqlite.ts';
export { isOfNoUse } from './ours.ts';

/** Another number makes every cache again. Raise it whenever something in a cache would come out differently. */
const FORM = 33;

/**
 * An item is whatever a list can show: a record or an event. Everything lists filter, group or sort by is a fact, one row
 * for each value, so no property needs a column of its own. `changes` says which items each new version touched.
 *
 * `record` is the one an event is about. `called` is the name in small letters, `sort` puts names in order, and `said` has
 * all the words of an item itself, in small letters too. `row` is what else is shown of it. `own` is what others are worked
 * out from, and `worked` what was worked out from others.
 *
 * `names` says which record names which others in its file.
 *
 * `texts` has the saved files of the project, without a text for one that nothing is made from, and `compared` the real size
 * and date of events when somebody last made sure that they still say the same. `media` is what is
 * known about the files that records list, so none is read again before it changes. `measured` has what the type of a file
 * found out about it, by its fingerprint, and so once for the same file in two places. `websites` has what a website says about
 * the page behind a link. `sources` says what each record was made
 * from, and with `made` whether its items came out the same. Users aren't there, since only the shared files say something about them.
 * `listed` says which files and links each record or its history lists, by their place or their address.
 */
const TABLES = `
  create table items (
    n integer primary key,
    id text not null unique,
    kind text not null,
    type text,
    record text,
    name text not null,
    called text not null,
    sort text not null,
    said text not null,
    row text not null,
    own text,
    worked text not null
  ) strict;
  create index items_in_order on items (kind, sort, id);
  create index items_of_type on items (type, sort, id, name);
  create index items_by_words on items (kind, said, record);
  create index records_called on items (called, id) where kind <> 'activity';
  create index items_of_record on items (record);
  create table facts (
    kind text not null,
    property text not null,
    n integer not null,
    place integer not null,
    value any not null,
    primary key (kind, property, n, place)
  ) strict, without rowid;
  create index facts_of_item on facts (n);
  create table names (id text not null, named text not null, primary key (id, named)) strict, without rowid;
  create index names_of_named on names (named, id);
  create table texts (place text primary key, size integer not null, changed real not null, text text) strict;
  create table compared (place text primary key, size integer not null, changed real not null) strict;
  create table media (place text primary key, size integer, changed real, found text) strict;
  create index media_by_mark on media (found->>'$.sha256');
  create table measured (
    mark text not null,
    type text not null,
    version text not null,
    said text not null,
    primary key (mark, type)
  ) strict, without rowid;
  create table websites (link text primary key, said text not null) strict, without rowid;
  create table sources (record text primary key, mark text not null, made text not null) strict;
  create table listed (record text not null, place text not null, primary key (record, place)) strict, without rowid;
  create index listed_by_place on listed (place, record);
  create table changes (version integer not null, n integer not null, primary key (version, n)) strict, without rowid;
  create table notes (name text primary key, value text not null) strict, without rowid;
`;

export type Value = SQLInputValue;
/** What is saved as a fact. A link is JSON, a list of its name and its address. */
export type Fact = string | number;

/** What was put in as JSON. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-parameters -- only our own code wrote it, in this form
export const unpacked = <Of>(text: string): Of => JSON.parse(text) as Of;

/** Everything else in this program stands still meanwhile, so whoever has more time tries again. */
const PATIENCE = 50;

/** Deletes a cache with the files SQLite keeps beside it. */
export function deleteCache(place: string): void {
  for (const end of ['', '-wal', '-shm', '-journal']) rmSync(place + end, { force: true });
}

/**
 * A change that can rest between two steps, so that whoever waits for it can do something else meanwhile. After each it says
 * how much of it is done, from 0 to 1.
 */
export type Steps<Of> = Generator<number, Of>;

/** Does all of it without a rest. */
export function atOnce<Of>(steps: Steps<Of>): Of {
  let step = steps.next();
  while (step.done !== true) step = steps.next();
  return step.value;
}

export class Database {
  readonly #file: DatabaseSync;
  readonly #statements = new Map<string, StatementSync>();

  /** Opens a cache. Without a place it is only kept in memory. */
  constructor(place?: string) {
    this.#file = new DatabaseSync(place ?? ':memory:', { timeout: PATIENCE });
    try {
      this.#prepare(place);
    } catch (error) {
      this.close();
      throw error;
    }
  }

  #prepare(place: string | undefined): void {
    // In this order, because changing the journal waits for the disk until it is told not to
    this.#file.exec('pragma synchronous = off; pragma journal_mode = wal');
    this.#together('begin immediate', () => {
      const mark = place === undefined ? 0 : markOf(place);
      if (this.one('select count(*) from sqlite_schema') === 0) {
        this.#file.exec(TABLES);
        this.#file.exec(`pragma user_version = ${FORM}; pragma application_id = ${mark}`);
      } else if (this.one('pragma user_version') !== FORM || this.one('pragma application_id') !== mark)
        throw new NotOurs();
    });
  }

  #statement(sql: string): StatementSync {
    const known = this.#statements.get(sql) ?? this.#file.prepare(sql);
    known.setReturnArrays(true);
    this.#statements.set(sql, known);
    return known;
  }

  /** Every row, as a list of its values. */
  all<Row extends readonly Value[]>(sql: string, ...values: readonly Value[]): Row[] {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only our own SQL decides what comes back
    return this.#statement(sql).all(...values) as unknown as Row[];
  }

  /** The first value of the first row. */
  one(sql: string, ...values: readonly Value[]): Value | undefined {
    return this.all(sql, ...values)[0]?.[0];
  }

  run(sql: string, ...values: readonly Value[]): void {
    this.#statement(sql).run(...values);
  }

  /** All of it happens or nothing does, and nobody else changes anything meanwhile. */
  change = <Of>(work: () => Of): Of => this.#together('begin immediate', work);

  /** The same in steps. Nobody may use this connection between them, since whatever they did would be a part of it. */
  *changing<Of>(work: () => Steps<Of>): Steps<Of> {
    this.#file.exec('begin immediate');
    try {
      const done = yield* work();
      this.#file.exec('commit');
      return done;
    } finally {
      if (this.#file.isTransaction) this.#file.exec('rollback'); // also when nobody goes on with it
    }
  }

  /** Sees everything as it is at one moment, also while somebody else changes it. */
  read = <Of>(work: () => Of): Of => this.#together('begin', work);

  #together<Of>(begin: string, work: () => Of): Of {
    this.#file.exec(begin);
    try {
      const done = work();
      this.#file.exec('commit');
      return done;
    } catch (error) {
      if (this.#file.isTransaction) this.#file.exec('rollback');
      throw error;
    }
  }

  close(): void {
    this.#file.close();
  }
}
