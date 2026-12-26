/** What stands after branches were put together that didn't know of each other. */
import { isDeepStrictEqual } from 'node:util';
import { addressOf } from '#backend/rules/files.ts';
import type { ListedFile } from '#backend/rules/shapes.ts';

interface Following {
  readonly id: string;
  readonly follows?: readonly string[];
}

export interface Known<Of> {
  readonly event: Of;
  /** What it says since then, such as without the files that were handed in. */
  now: Of;
  /** Whether everything it goes back to is there. */
  readonly isWhole: boolean;
  /** How many came before it. */
  readonly place: number;
  /** Those that it names under `follows`. */
  readonly named: readonly Known<Of>[];
  /** Those before it that whoever wrote it didn't know of. */
  readonly unknown: ReadonlySet<Known<Of>>;
  /** Those that say the same and didn't know of it, nor it of them. */
  readonly twins: Set<Known<Of>>;
  /** Those that name it under `follows`. */
  readonly next: Known<Of>[];
}

/** Events of one kind that no other follows yet. More than one means that branches were put together. */
export class Last<Of extends Following> {
  readonly #isAlike: (one: Of, other: Of) => boolean;
  readonly #known = new Map<string, Known<Of>>();
  readonly #all: Known<Of>[] = [];
  /** Those that no other names under `follows`. */
  readonly #ends = new Set<Known<Of>>();
  #standing: readonly Known<Of>[] | undefined;

  /** `isAlike` says whether two say the same. */
  constructor(isAlike: (one: Of, other: Of) => boolean) {
    this.#isAlike = isAlike;
  }

  /** Gives one that says the same without knowing of this one, if there is any. */
  add(event: Of): Of | undefined {
    const follows = event.follows ?? [];
    const named = follows.flatMap((id) => this.#known.get(id) ?? []);
    const unknown = this.#unknownTo(named);
    // After something that is missing, nobody can say whether it knew of another
    const isWhole = named.length === follows.length && named.every((one) => one.isWhole);
    const others = unknown.filter((one) => isWhole && one.isWhole);
    const twins = new Set(others.filter((one) => this.#isAlike(one.event, event)));
    const place = this.#all.length;
    const own: Known<Of> = { event, now: event, isWhole, place, named, unknown: new Set(unknown), twins, next: [] };
    for (const one of twins) one.twins.add(own);
    for (const one of named) {
      one.next.push(own);
      this.#ends.delete(one);
    }
    this.#known.set(event.id, own);
    this.#all.push(own);
    this.#ends.add(own);
    this.#standing = undefined;
    return [...twins].at(-1)?.event;
  }

  /** Those that nobody knew of who only knew these, oldest first. */
  #unknownTo(named: readonly Known<Of>[]): Known<Of>[] {
    const [first, ...rest] = named.map((one) => new Set([...one.unknown, ...this.#all.slice(one.place + 1)]));
    const missed = first ? [...first].filter((one) => rest.every((others) => others.has(one))) : this.#all;
    return missed.filter((one) => !named.includes(one));
  }

  /** Changes what those that stand say. */
  change(work: (one: Of) => Of): void {
    for (const one of this.standing) one.now = work(one.now);
  }

  get all(): readonly Of[] {
    return this.standing.map(({ now }) => now);
  }

  /** The one with this ID. */
  get(id: string): Known<Of> | undefined {
    return this.#known.get(id);
  }

  /** Whether whoever wrote the second knew of the first. */
  isKnown(id: string, to: string): boolean {
    const [one, other] = [this.#known.get(id), this.#known.get(to)];
    return one !== undefined && other !== undefined && one.place < other.place && !other.unknown.has(one);
  }

  get standing(): readonly Known<Of>[] {
    this.#standing ??= standingOf(this.#ends);
    return this.#standing;
  }

  /**
   * What the next one has to name, since whoever writes it knows of all that is there. So these are also those that no longer
   * stand because of a twin.
   */
  get ends(): string[] {
    return Array.from(this.#ends, ({ event }) => event.id);
  }
}

interface Listing extends Following {
  readonly files: readonly ListedFile[];
  readonly attachments?: readonly ListedFile[];
  readonly note?: string;
}

/** Whether two list exactly the same files, with the same said about them. */
const isSameList = (one: Listing, other: Listing): boolean =>
  isDeepStrictEqual([one.files, one.attachments, one.note], [other.files, other.attachments, other.note]);

const NAMED = 3;

/** The files that only some of these have, or all when they have the same names. */
function apart(rows: readonly Listing[]): string {
  const all = rows.map(({ files }) => files.map(addressOf));
  const own = all.map((names) => names.filter((name) => !all.every((others) => others.includes(name))));
  return (own.every((names) => names.length === 0) ? all : own)
    .map((names) => {
      const rest = names.length > NAMED ? [`${names.length - NAMED} more`] : [];
      return `once with ${[...names.slice(0, NAMED), ...rest].join(', ') || 'none of these'}`;
    })
    .join(' and ');
}

/** Events that list files. */
export const listing = <Of extends Listing>(): Last<Of> => new Last<Of>(isSameList);

/** Those that still name a file, oldest first. */
export const withFiles = <Of extends Listing>({ all }: Last<Of>): readonly Of[] =>
  all.filter((one) => one.files.length > 0);

/** What two branches did, or nothing. Two that did exactly the same leave nothing to say. */
export function apartIn<Of extends Listing>(last: Last<Of>): string | undefined {
  const all = withFiles(last).filter((one, n, rows) => rows.findIndex((other) => isSameList(one, other)) === n);
  return all.length > 1 ? `on two branches, ${apart(all)}` : undefined;
}

/** What it took the place of, which is also what its twins did. */
export const replacedBy = <Of>({ named, twins }: Known<Of>): readonly Known<Of>[] =>
  [named, ...Array.from(twins, (twin) => twin.named)].flat();

/** The other ends that came after one. What follows an event also follows its twins. */
function endsAfter<Of>(end: Known<Of>, ends: ReadonlySet<Known<Of>>): ReadonlySet<Known<Of>> {
  const [found, seen] = [new Set<Known<Of>>(), new Set([end])];
  const open = [end];
  for (let one = open.pop(); one && found.size < ends.size - 1; one = open.pop())
    // The nearest to an end is the last one here, and so the first to go on from
    for (const other of [...Array.from(one.twins, (twin) => twin.next), one.next].flat()) {
      if (seen.has(other)) continue;
      seen.add(other);
      open.push(other);
      if (ends.has(other)) found.add(other);
    }
  return found;
}

/**
 * Those that nothing took the place of. When one branch goes from A to B and another from B to A, each takes the place of the
 * other, so both stand. Everything leads to an end, so only the ends have to be compared.
 */
function standingOf<Of>(ends: ReadonlySet<Known<Of>>): readonly Known<Of>[] {
  const after = new Map(Array.from(ends, (one) => [one, endsAfter(one, ends)]));
  return [...ends].filter((one) => [...(after.get(one) ?? [])].every((other) => after.get(other)?.has(one) === true));
}
