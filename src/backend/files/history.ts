/** Works out how the steps of an asset stand from what happened to it, in the shapes the rules take. */
import { addressOf } from '#backend/rules/files.ts';
import { apartIn, type Last, listing, withFiles } from './branches.ts';
import type { AssetEvent } from './events.ts';
import { Judgement, type Needed, resultFrom, type Said, verdictFrom } from './judgement.ts';
import { Names } from './renamed.ts';
import type { Report, Result, Step } from '#backend/rules/shapes.ts';
import type { Happened } from './read.ts';
import { givenTo, whoOf } from './who.ts';
import { printsOf, type Views, viewsOf } from './views.ts';
import { type HandIn, type Makers, makersOf, type Work, Works } from './works.ts';

type Event<What extends AssetEvent['what']> = Happened<Extract<AssetEvent, { what: What }>>;
type Live = Event<'live'>;
type Judged = Event<'validated' | 'reviewed'>;

/** What the plan, the asset type and the team say about each step, once they are known. None of it comes from a report. */
export interface Today {
  readonly revisions: ReadonlyMap<string, string>;
  /** The steps it is built on. */
  readonly below: ReadonlyMap<string, readonly string[]>;
  /** The validations it requires. */
  readonly required: ReadonlyMap<string, readonly string[]>;
  /** Whether this name is that of somebody who made a step. */
  readonly isMaker: (made: Makers, name: string) => boolean;
}
/** Of a report that isn't about the files of today, so it is like none of them. */
const NO_REVISION = '';

interface Shown {
  readonly judgement: Judgement;
  readonly needed: Needed;
  readonly report: Report;
}

export interface EarlierReview {
  readonly step: string;
  /** What was reviewed. None when its hand-in is missing. */
  readonly handIn: HandIn | undefined;
  /** With the results its reviewer saw. */
  readonly report: Required<Said>;
}

interface StepNow {
  work: Work | undefined;
  readonly handIns: Last<HandIn>;
  readonly live: Last<Live>;
  /** The last time somebody said who works on it. */
  assigned: Event<'assigned'> | undefined;
}

export class History {
  /** How many events came before each. */
  readonly #places = new Map<string, number>();
  readonly #steps = new Map<string, StepNow>();
  readonly #works = new Works();
  /** The fingerprint of every file that was handed in, by its last name. */
  readonly #prints = new Map<string, string>();
  readonly names = new Names();
  canceled: Event<'canceled'> | undefined;

  constructor(events: readonly Happened<AssetEvent>[] = []) {
    for (const event of events) this.add(event);
  }

  /** Goes on with what happened next. Only this order counts, since a clock can be wrong. */
  add(event: Happened<AssetEvent>): void {
    this.#places.set(event.id, this.#places.size);
    switch (event.what) {
      case 'canceled':
        this.canceled = event;
        break;
      case 'resumed':
        this.canceled = undefined;
        break;
      case 'live':
        this.#step(event.step).live.add(event);
        break;
      case 'assigned':
        this.#step(event.step).assigned = event;
        break;
      case 'handed in':
        this.#handIn(event);
        break;
      case 'validated':
        this.#judge(event, (judgement, isNow) => {
          judgement.validated(event.id, this.names.inResult(resultFrom(event), isNow), event.follows ?? []);
        });
        break;
      case 'reviewed':
        this.#judge(event, (judgement) => {
          judgement.reviewed(event.id, this.names.inEvidence(verdictFrom(event)), {
            saw: new Set(event.results),
            follows: event.follows ?? [],
          });
        });
        break;
      case 'created':
      case 'commented':
      case 'deleted':
        break; // these change nothing about a step
    }
  }

  #step(key: string): StepNow {
    const now = this.#steps.get(key) ?? {
      work: undefined,
      handIns: listing(),
      live: listing(),
      assigned: undefined,
    };
    this.#steps.set(key, now);
    return now;
  }

  #handIn(event: HandIn): void {
    const now = this.#step(event.step);
    const views = viewsOf(event, this.#prints);
    const same = this.#sameAs(event, views, now);
    if (same) this.names.renamed(same.all.at(-1) ?? [], views);
    if (same?.makers.every(({ id }) => !now.handIns.isKnown(id, event.id)) === true) same.makers.push(event);
    this.#works.add(event, views, same);
    this.#goOn(event.step, now);
    const all = new Set([...event.files, ...(event.attachments ?? [])].map(addressOf));
    now.live.change((live) => ({ ...live, files: live.files.filter((file) => !all.has(addressOf(file))) }));
  }

  /** Gives a step the last hand-in that counts, which is an earlier one when somebody had already gone on from the same files. */
  #goOn(step: string, now: StepNow): void {
    const handIn = now.handIns.all.at(-1);
    const work = handIn && this.#works.get(handIn.id);
    if (!work) return;
    work.handIn = handIn;
    now.work = work;
    this.names.here(step, handIn);
    for (const [path, print] of printsOf(handIn)) this.#prints.set(path, print);
    // Only its own results name its files, but evidence can name those of other steps
    for (const one of this.names.saysNews() ? this.#works.all : [work])
      for (const judgement of one.judgements.values()) judgement.rename(this.names, one === work);
  }

  /** The work that has the same files. */
  #sameAs(event: HandIn, views: Views, { handIns }: StepNow): Work | undefined {
    const twin = handIns.add(event); // somebody on another branch handed in the same
    if (twin) return this.#works.get(twin.id);
    // While one that it follows is missing, nobody can say what became of the others
    const isWhole = (event.follows ?? []).every((id) => this.#works.get(id)?.handIn !== undefined);
    return isWhole ? this.#works.same(event.step, views) : undefined;
  }

  /** Changes what is said about the work this names, also when a newer one has already taken its place, so that it isn't the one of now. */
  #judge(
    { step, hand_in: id, built_on: builtOn }: Judged,
    change: (judgement: Judgement, isNow: boolean) => void,
  ): void {
    const work = this.#works.about(step, id);
    const { judgements } = work;
    const ground = this.#works.groundOf(builtOn);
    const judgement = judgements.get(ground) ?? new Judgement();
    change(judgement, work === this.#steps.get(step)?.work);
    judgements.delete(ground); // so that it becomes the last one
    judgements.set(ground, judgement);
  }

  /** A hand-in with the names its files have now. None when it is missing. */
  handIn = (id: string): HandIn | undefined => this.#works.get(id)?.handIn;

  holds = (id: string): string => this.#works.holds(id);

  /** What a result or a review of a step has to name now, and what was said about it before. None while it has no files. */
  judged(key: string, today?: Today) {
    const handIn = this.#steps.get(key)?.work?.handIn;
    const builtOn = this.#builtOn(today?.below.get(key) ?? []);
    const judgement = handIn && this.#works.get(handIn.id)?.judgements.get(this.#works.groundOf(builtOn));
    return (
      handIn && {
        names: { step: key, hand_in: handIn.id, ...(Object.keys(builtOn).length > 0 && { built_on: builtOn }) },
        results: judgement?.last ?? [],
        /** The results that the next one takes the place of. */
        lastAbout: (result: Result) => judgement?.lastAbout(result) ?? [],
        /** The reviews that the next one takes the place of. */
        reviews: judgement?.lastReviews ?? [],
      }
    );
  }

  /** The hand-ins these steps have now. */
  #builtOn(below: readonly string[]): NonNullable<Judged['built_on']> {
    return Object.fromEntries(
      below.flatMap((step) => {
        const id = this.#steps.get(step)?.work?.handIn?.id;
        return id === undefined ? [] : [[step, id]];
      }),
    );
  }

  /** The results that a reviewer saw, with the names their files have now. */
  seenBy({ hand_in: id, built_on: builtOn, results }: Event<'reviewed'>): Result[] {
    return this.#works.get(id)?.judgements.get(this.#works.groundOf(builtOn))?.seen(new Set(results)) ?? [];
  }

  /**
   * Of all that was found about the files a step has now it is what is about those it is built on now too, or else the last.
   * While nobody has said which of two hand-ins counts, no review does.
   */
  #shown(key: string, today: Today | undefined): Shown | undefined {
    const { work, handIns } = this.#steps.get(key) ?? {};
    if (!work) return undefined;
    const steps = today?.below.get(key);
    const now = steps && work.judgements.get(this.#works.groundOf(this.#builtOn(steps)));
    const judgement = now ?? [...work.judgements.values()].at(-1);
    if (!judgement) return undefined;
    const needed: Needed = {
      required: today?.required.get(key) ?? [],
      isMaker: (name) => today?.isMaker(makersOf(work), name) === true,
    };
    const { results, review } = judgement.said(needed);
    const revision = (now && today?.revisions.get(key)) ?? NO_REVISION;
    const counts = review !== undefined && (!handIns || apartIn(handIns) === undefined);
    const report: Report = { revision, results, ...(counts && { review }) };
    return { judgement, needed, report };
  }

  /**
   * Whoever took it over last: somebody gave it to them, or they named live files or handed in. Live files that nobody signed
   * change nothing.
   */
  assignee(key: string): Step['maker'] {
    const { work, live, assigned } = this.#steps.get(key) ?? {};
    const placeOf = ({ id }: { readonly id: string }) => this.#places.get(id) ?? 0;
    const [last] = [assigned, live && withFiles(live).findLast(({ who: by }) => by), work?.handIn]
      .filter((event) => event !== undefined)
      .toSorted((a, b) => placeOf(b) - placeOf(a));
    const who = last?.what === 'assigned' ? givenTo(last) : last?.who;
    return who && whoOf(who);
  }

  /** What a step has besides its plan. */
  step(key: string, today?: Today): Omit<Step, 'stage'> {
    const { work, live: all } = this.#steps.get(key) ?? {};
    const handIn = work?.handIn;
    const live = all && withFiles(all).at(-1);
    const report = this.#shown(key, today)?.report;
    const made = work && makersOf(work);
    const maker = made?.maker ?? this.assignee(key);
    return {
      ...made,
      ...(maker && { maker }),
      ...(handIn?.note !== undefined && { note: handIn.note }),
      ...(live && { live: live.files }),
      ...(handIn && { files: handIn.files }),
      ...(handIn?.attachments && { attachments: handIn.attachments }),
      ...(report && { report }),
    };
  }

  /** What the next event of this kind has to name under `follows`. */
  last(what: 'handed in' | 'live', key: string): string[] {
    const step = this.#steps.get(key);
    return (what === 'live' ? step?.live : step?.handIns)?.ends ?? [];
  }

  /** What two branches did to a step without knowing of each other, until somebody says what counts. */
  problems(key: string): string[] {
    const { handIns, live } = this.#steps.get(key) ?? {};
    const [files, working] = [handIns && apartIn(handIns), live && apartIn(live)];
    return [
      ...(files === undefined ? [] : [`${key}: handed in ${files}, so hand in again with all that should stay`]),
      ...(working === undefined ? [] : [`${key}: live files were named ${working}, so name again all that are live`]),
    ];
  }

  /** Every review that isn't the one of its step, oldest first. */
  earlierReviews(today?: Today): EarlierReview[] {
    const works = [...this.#works.all];
    const all = works.flatMap(({ step, handIn, judgements }) => {
      const now = !today || today.below.has(step) ? this.#shown(step, today) : undefined;
      return Array.from(judgements.values(), (judgement) => {
        const counts = now?.judgement === judgement && now.report.review !== undefined;
        const reviews = judgement.reviewsBut(counts ? now.needed : undefined);
        return reviews.map(({ id, report }) => [this.#places.get(id) ?? 0, { step, handIn, report }] as const);
      }).flat();
    });
    return all.toSorted(([a], [b]) => a - b).map(([, review]) => review);
  }
}
