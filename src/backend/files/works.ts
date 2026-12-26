/** What somebody made for each step of an asset, with everything said about it. */
import { byCharacter } from '#backend/rules/lists.ts';
import { contentOf } from '#backend/rules/revision.ts';
import type { Step } from '#backend/rules/shapes.ts';
import type { AssetEvent } from './events.ts';
import type { Judgement } from './judgement.ts';
import type { Happened } from './read.ts';
import { asSameWork, isExactly, type Views } from './views.ts';
import { whoOf } from './who.ts';

export type HandIn = Happened<Extract<AssetEvent, { what: 'handed in' }>>;

/** The hand-ins of the steps that something is built on, by their ID. */
type BuiltOn = Readonly<Record<string, string>>;

/** Handing it in again with renamed files doesn't make it another one. */
export interface Work {
  readonly step: string;
  /** What it holds, however its files are called now, or the ID of its hand-in when that is missing. */
  readonly holds: string;
  /** With the names the files have now. None when it is missing. */
  handIn: HandIn | undefined;
  /** The files of each of its hand-ins, oldest first. */
  readonly all: Views[];
  /** How many hand-ins there were before its last one. */
  last: number;
  /** Its first hand-in, and those by others who made the same without knowing of it. */
  readonly makers: HandIn[];
  /** By what it was built on then. The one of the last event is the last. */
  readonly judgements: Map<string, Judgement>;
}

export type Makers = Pick<Step, 'maker' | 'other_makers'>;
export function makersOf({ makers }: Work): Makers {
  const [maker, ...others] = makers.map(({ who }) => whoOf(who));
  return { ...(maker && { maker }), ...(others.length > 0 && { other_makers: others }) };
}

const begun = (step: string, holds: string, handIn?: HandIn): Work => ({
  step,
  holds,
  handIn,
  all: [],
  last: 0,
  makers: handIn ? [handIn] : [],
  judgements: new Map(),
});

export class Works {
  /** By the ID of each hand-in. */
  readonly #known = new Map<string, Work>();
  #count = 0;
  /** By what they hold, so that a long history takes no longer to search than a short one. */
  readonly #alike = new Map<string, Set<Work>>();

  get(id: string): Work | undefined {
    return this.#known.get(id);
  }

  get all(): ReadonlySet<Work> {
    return new Set(this.#known.values());
  }

  /** Those that can be the same as these files. */
  #like(step: string, views: Views): Set<Work>[] {
    return views.map(({ content }, n) => {
      const key = `${step} ${n} ${content}`;
      const works = this.#alike.get(key) ?? new Set();
      this.#alike.set(key, works);
      return works;
    });
  }

  /** Takes a hand-in as the next one of a work, or as the first of a new one. */
  add(event: HandIn, views: Views, work = begun(event.step, contentOf(event), event)): Work {
    work.all.push(views);
    work.last = this.#count++;
    for (const works of this.#like(event.step, views)) works.add(work);
    this.#known.set(event.id, work);
    return work;
  }

  /** The one with this hand-in, also while that is missing. */
  about(step: string, id: string): Work {
    const work = this.#known.get(id) ?? begun(step, id);
    this.#known.set(id, work);
    return work;
  }

  /**
   * The newest one that these files belong to, best one that had exactly them. Names that changed one after another can come
   * to files that nobody saw, so any other has to go with all that were handed in for it.
   */
  same(step: string, now: Views): Work | undefined {
    const works = [...new Set(this.#like(step, now).flatMap((some) => Array.from(some)))];
    works.sort((a, b) => b.last - a.last);
    return (
      works.find(({ all }) => all.some((before) => isExactly(before, now))) ??
      works.find(({ all }) => all.every((before) => asSameWork(before, now) !== undefined))
    );
  }

  /** What a hand-in holds, in the words of the rules and with the names of now, or its own ID when it is missing. */
  holds(id: string): string {
    const handIn = this.#known.get(id)?.handIn;
    return handIn ? contentOf(handIn) : id;
  }

  /** The same for hand-ins that hold the same. One that is missing is like no other. */
  groundOf = (builtOn: BuiltOn = {}): string =>
    JSON.stringify(
      Object.entries(builtOn)
        .toSorted(([a], [b]) => byCharacter(a, b))
        .map(([step, id]) => [step, this.#known.get(id)?.holds ?? id]),
    );
}
