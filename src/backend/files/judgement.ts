/** Everything found about one hand-in together with what it was built on, and the review that counts for it. */
import type { Report, Result } from '#backend/rules/shapes.ts';
import { type Known, Last, replacedBy } from './branches.ts';
import type { AssetEvent } from './events.ts';
import type { Happened } from './read.ts';
import type { Names } from './renamed.ts';
import { whoOf } from './who.ts';

type Event<What extends AssetEvent['what']> = Happened<Extract<AssetEvent, { what: What }>>;

type Review = NonNullable<Report['review']>;
/** Which validations it covers follows from the results its reviewer saw. */
type Verdict = Omit<Review, 'validations'>;
/** What a report says, without what it is about. */
export type Said = Pick<Report, 'results' | 'review'>;

/** What a result is about. */
export const placeOf = ({ validation, file, where }: Result) => JSON.stringify([validation, file, where]);
const wordsOf = (result: Result) => {
  const { outcome, finding, evidence, data } = result;
  return JSON.stringify([placeOf(result), outcome, finding, evidence, data]);
};

/** Found again in the same words is no news. */
export const isSame = (one: Result, other: Result) => wordsOf(one) === wordsOf(other);

/** What a review needs to count. */
export interface Needed {
  /** The validations that an approval has to cover. */
  readonly required: readonly string[];
  readonly isMaker: (name: string) => boolean;
}
type Saw = ReadonlySet<string>;
type Seen = ReadonlySet<Known<Found>>;
interface Judged {
  readonly id: string;
  readonly follows: readonly string[];
  /** Everything it says, to compare it with others. */
  readonly words: string;
}
interface Found extends Judged {
  readonly result: Result;
}
interface Listed extends Found {
  /** All about the same. */
  readonly last: Last<Found>;
}
interface Reviewed extends Judged {
  readonly verdict: Verdict;
  readonly saw: Saw;
}

/** Two people who say the same have still given two reviews. */
const saidIn = ({ who, kind, verdict, finding, evidence, data }: Verdict) =>
  JSON.stringify([who.by, kind, verdict, finding, evidence, data]);
const isAlike = (one: Judged, other: Judged) => one.words === other.words;
const areAlike = (all: readonly Judged[], others: readonly Judged[]) =>
  all.every(({ words }, n) => words === others[n]?.words);

/** One of each that say the same. */
function once(all: Iterable<Known<Found>>): Known<Found>[] {
  const each = new Map<string, Known<Found>>();
  for (const one of all) if (!each.has(one.event.words)) each.set(one.event.words, one);
  return [...each.values()];
}

/** What somebody saw in its place, or nothing when that was not there yet. */
function asSeen(one: Known<Found>, saw: Seen): Known<Found>[] {
  const all = new Set([one]);
  // It also goes on with what is added here, each only once, however often branches were put together
  for (const each of all) if (!saw.has(each)) for (const other of replacedBy(each)) all.add(other);
  return [...all].filter((each) => saw.has(each));
}

/**
 * Whether a review has ended because another result took the place of one that its reviewer saw, no matter which of the two
 * came first. Nothing else decides this, and every event stays, so another answer here needs no other files.
 */
const hasEnded = (last: readonly Known<Found>[], saw: Seen) =>
  last.some((one) => !saw.has(one) && asSeen(one, saw).length > 0);

/** The validations whose every result the reviewer saw. A result that is missing covers nothing. */
function covered(all: readonly Known<Found>[], saw: Seen): string[] {
  const unseen = new Set(all.filter((one) => !saw.has(one)).map(({ event }) => event.result.validation));
  return [...new Set(all.map(({ event }) => event.result.validation))].filter((id) => !unseen.has(id));
}

export function resultFrom({
  validation,
  file,
  where,
  outcome,
  finding,
  who,
  evidence,
  data,
}: Event<'validated'>): Result {
  return {
    validation,
    ...(file !== undefined && { file }),
    ...(where !== undefined && { where }),
    outcome,
    finding,
    ...(who && { who: whoOf(who) }),
    ...(evidence && { evidence }),
    ...(data && { data }),
  };
}

export function verdictFrom({
  at,
  who,
  user_type: type,
  verdict,
  finding,
  evidence,
  data,
}: Event<'reviewed'>): Verdict {
  return {
    at: at.toISOString(),
    who: whoOf(who),
    kind: type,
    verdict,
    finding,
    ...(evidence && { evidence }),
    ...(data && { data }),
  };
}

export class Judgement {
  readonly #results = new Map<string, Listed>();
  /** By what they are about. The one of the last result is the last. */
  readonly #places = new Map<string, Last<Found>>();
  /** The results that count, until there is another. */
  #counting: readonly Known<Found>[] | undefined;
  #reviews: Reviewed[] = [];
  #lastReviews = new Last<Reviewed>(isAlike);

  /** `follows` are the results it takes the place of. One about something else stays. */
  validated(id: string, result: Result, follows: readonly string[]): void {
    const place = placeOf(result);
    const last = this.#places.get(place) ?? new Last<Found>(isAlike);
    const found = { id, follows, words: wordsOf(result), result };
    last.add({ ...found, follows: follows.filter((one) => (this.#results.get(one)?.last ?? last) === last) });
    this.#places.delete(place); // so that it becomes the last one
    this.#places.set(place, last);
    this.#results.set(id, { ...found, last });
    this.#counting = undefined;
  }

  /** `follows` are the reviews it takes the place of. */
  reviewed(id: string, verdict: Verdict, { saw, follows }: { readonly saw: Saw; readonly follows: readonly string[] }) {
    const review = { id, follows, words: saidIn(verdict), verdict, saw };
    this.#lastReviews.add(review);
    this.#reviews.push(review);
  }

  /** Those that the next one has to follow. */
  get lastReviews(): string[] {
    return this.#lastReviews.ends;
  }

  /** What the next result about the same has to follow. */
  lastAbout(result: Result): string[] {
    return this.#places.get(placeOf(result))?.ends ?? [];
  }

  /**
   * The results that count. Two about the same thing came from two branches, and both do. Also two that say the same, since a
   * reviewer can have seen one of them and not the other.
   */
  get #last(): readonly Known<Found>[] {
    this.#counting ??= [...this.#places.values()].flatMap(({ standing }) => standing);
    return this.#counting;
  }

  /**
   * One that no other follows and that hasn't ended. Of several, whoever asked for changes hasn't seen them made. An approval
   * takes nothing from another whose reviewer saw more, so the one that lacks the least of what is required counts. A maker's
   * own is only there to be refused, so it never stands in the way of another.
   */
  #review({ required, isMaker }: Needed): Reviewed | undefined {
    const last = this.#last;
    const open = this.#lastReviews.all.filter(({ saw }) => !hasEnded(last, this.#allSeen(saw)));
    const others = open.filter(({ verdict }) => !isMaker(verdict.who.by));
    const all = others.length > 0 ? others : open;
    const asked = all.findLast(({ verdict }) => verdict.verdict === 'needs changes');
    if (asked || all.length < 2) return asked ?? all[0];
    const lacks = ({ saw }: Reviewed) => new Set(required).difference(new Set(covered(last, this.#allSeen(saw)))).size;
    const least = Math.min(...all.map(lacks));
    return all.findLast((one) => lacks(one) === least);
  }

  /** Lets it follow the names of the files. `isNow` says that it is about those the step has now. */
  rename(names: Names, isNow: boolean): void {
    const [before, reviews] = [[...this.#results.values()], this.#reviews];
    const results = before.map((one) => {
      const result = names.inResult(one.result, isNow);
      return { ...one, result, words: wordsOf(result) };
    });
    const verdicts = reviews.map((one) => {
      const verdict = names.inEvidence(one.verdict);
      return { ...one, verdict, words: saidIn(verdict) };
    });
    if (areAlike(results, before) && areAlike(verdicts, reviews)) return;
    // Under the new names others can say the same
    this.#places.clear();
    this.#results.clear();
    this.#reviews = [];
    this.#lastReviews = new Last<Reviewed>(isAlike);
    for (const { id, result, follows } of results) this.validated(id, result, follows);
    for (const { id, verdict, saw, follows } of verdicts) this.reviewed(id, verdict, { saw, follows });
  }

  /** What somebody saw who saw these. */
  seen(saw: Saw): Result[] {
    return this.#seen(this.#allSeen(saw)).map(({ event }) => event.result);
  }

  /** Whoever saw one that says the same has seen it. */
  #allSeen(saw: Saw): Seen {
    const own = [...saw].flatMap((id) => this.#results.get(id)?.last.get(id) ?? []);
    return new Set([...own, ...own.flatMap(({ twins }) => Array.from(twins))]);
  }

  #seen(saw: Seen): Known<Found>[] {
    return once(this.#last.flatMap((one) => asSeen(one, saw)));
  }

  /** The results that count, each with its ID. */
  get last(): { readonly id: string; readonly result: Result }[] {
    return once(this.#last).map(({ event: { id, result } }) => ({ id, result }));
  }

  /** The results that count, and the review that does. */
  said(needed: Needed): Said {
    const [last, review] = [this.#last, this.#review(needed)];
    return {
      results: once(last).map(({ event }) => event.result),
      ...(review && { review: { ...review.verdict, validations: covered(last, this.#allSeen(review.saw)) } }),
    };
  }

  /** Every review with its ID and the results its reviewer saw, or all but the one that counts when this is needed. */
  reviewsBut(shownFor: Needed | undefined): { readonly id: string; readonly report: Required<Said> }[] {
    const shown = shownFor && this.#review(shownFor);
    const others = this.#reviews.filter((one) => one !== shown);
    return others.map(({ id, verdict, saw }) => {
      const all = this.#allSeen(saw);
      const seen = this.#seen(all);
      const review = { ...verdict, validations: covered(seen, all) };
      return { id, report: { results: seen.map(({ event }) => event.result), review } };
    });
  }
}
