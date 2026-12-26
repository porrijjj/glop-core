/** Everything that happened to an asset. */
import type { Item } from '#backend/cache/item.ts';
import type { ExtensionHere, Setup } from '#backend/cache/setup.ts';
import type { CurrentAsset } from '#backend/files/current.ts';
import type { SavedAsset } from '#backend/files/read.ts';
import { reviewedAs, saidOf, type WorkflowProgress } from '#backend/rules/steps.ts';
import { filesThen } from './beside.ts';
import { commentHappening, type Commented, fileNames } from './comments.ts';
import { eventItem, type Happening, madeFor } from './event.ts';
import { type Moment, replay } from './replay.ts';
import { stepNames } from './step-names.ts';

type Event<What> = Extract<Moment['event'], { what: What }>;
/** What it is now, with its files as they were handed in. */
type Now = Pick<CurrentAsset, 'asset' | 'ever'>;
type Common = Pick<Happening, 'id' | 'at' | 'order' | 'who'>;

class Told {
  readonly #saved: SavedAsset;
  readonly #ever: Now['ever'];
  readonly #nameOf: (step: string) => string;
  /** The ID that a status of assets has in the project. */
  readonly #statusId: (own: string) => string;
  readonly #validations: ReadonlyMap<string, string>;
  readonly #comments: ReadonlyMap<string, Commented>;
  readonly #names: ReadonlyMap<string, string>;

  constructor(saved: SavedAsset, { asset, ever }: Now, here: ExtensionHere, { collections }: Setup) {
    this.#saved = saved;
    this.#ever = ever;
    this.#nameOf = stepNames(here, saved);
    this.#statusId = (own) => collections.ids.choice(here.extension.id, 'status', own);
    this.#validations = new Map(here.extension.validations.map(({ id, name }) => [id, name]));
    this.#comments = new Map(saved.events.flatMap((one) => (one.what === 'commented' ? [[one.id, one]] : [])));
    this.#names = fileNames(asset);
  }

  /** What an event says itself. None when it changed nothing worth telling. */
  itself(moment: Moment): Happening | undefined {
    const { event } = moment;
    const own = { id: event.id, at: event.at, order: event.order, ...(event.who && { who: event.who }) };
    switch (event.what) {
      case 'created': {
        const { fork } = this.#saved.text;
        return { ...own, kind: 'plan', says: fork ? `Forked from ${fork.origin.name}` : 'Asset added' };
      }
      case 'canceled':
        return { ...own, kind: 'moved', says: 'Canceled', text: event.why, status: this.#statusId('canceled') };
      case 'resumed':
        return { ...own, kind: 'moved', says: 'Resumed' };
      case 'commented':
        return this.#comment(event, moment);
      case 'reviewed':
        return this.#review(own, event, moment);
      case 'handed in':
      case 'validated':
        return this.#moved(own, event, moment);
      case 'live': // the files themselves say when somebody last changed them
      case 'assigned':
      case 'deleted':
    }
    return undefined;
  }

  #comment(event: Commented, { after, history }: Moment): Happening {
    // An answer is about what the first comment is about
    const step = (this.#comments.get(event.answers ?? '') ?? event).file?.step;
    if (step !== undefined) {
      const workflow = after.steps.get(step);
      const name = this.#names.get(event.file?.path ?? '');
      return commentHappening(event, this.#nameOf(step), workflow === undefined ? {} : { workflow }, name);
    }
    const status = history.canceled ? 'canceled' : after.status;
    return commentHappening(event, undefined, status === undefined ? {} : { status: this.#statusId(status) });
  }

  #review(own: Common, event: Event<'reviewed'>, { history }: Moment): Happening {
    const { step, verdict, finding, evidence } = event;
    const results = history.seenBy(event);
    return {
      ...own,
      kind: 'review',
      says: `${this.#nameOf(step)}: ${verdict}`,
      text: finding,
      files: evidence,
      workflow: reviewedAs(verdict),
      results,
      beside: filesThen(this.#saved, history, [...results, event], this.#ever),
    };
  }

  /** The first files of a step are news wherever it stands, also while it waits. */
  #moved(own: Common, event: Event<'handed in' | 'validated'>, { before, after }: Moment): Happening | undefined {
    const { step } = event;
    const made = event.what === 'handed in' && madeFor(step, [...event.files, ...(event.attachments ?? [])]);
    const workflow = after.steps.get(step);
    const name = this.#nameOf(step);
    const isFirst = after.handedIn.has(step) && !before.handedIn.has(step);
    if (workflow !== undefined && (isFirst || workflow !== before.steps.get(step)))
      return { ...own, kind: 'moved', says: `${name}: ${this.#reason(event) ?? saidOf(workflow)}`, workflow, ...made };
    if (event.what === 'validated') return undefined;
    return { ...own, kind: 'updated', says: `${name}: files updated`, ...(workflow && { workflow }), ...made };
  }

  /** A reviewer can ask for changes too, so a validation that does says which one it was. */
  #reason(event: Event<'handed in' | 'validated'>): string | undefined {
    if (event.what !== 'validated' || event.outcome !== 'fail') return undefined;
    return `${this.#validations.get(event.validation) ?? event.validation} failed`;
  }

  /** The steps that stand somewhere else because of what happened to another one. Nobody did that, so it names nobody. */
  consequences({ event, before, after }: Moment): Happening[] {
    const own = 'step' in event ? event.step : undefined;
    const isNews = ([step, workflow]: readonly [string, WorkflowProgress]) =>
      step !== own && before.handedIn.has(step) && after.handedIn.has(step) && before.steps.get(step) !== workflow;
    return Array.from(after.steps)
      .filter(isNews)
      .map(([step, workflow]) => ({
        id: `${event.id}.${step}`,
        at: event.at,
        order: event.order,
        kind: 'moved',
        says: `${this.#nameOf(step)}: ${saidOf(workflow)}`,
        workflow,
      }));
  }
}

/**
 * Tells what a fork has from its origin, which happened there and not to the fork: the hand-ins it names, and what was found
 * about them. Whatever is found about them later either takes the place of that, or happened when its name says.
 */
function copiedIn({ text: { fork } }: SavedAsset): (event: Moment['event']) => boolean {
  const handIns = new Set(Object.values(fork?.inherited ?? {}));
  return (event) =>
    event.what === 'handed in'
      ? handIns.has(event.id)
      : (event.what === 'validated' || event.what === 'reviewed') &&
        handIns.has(event.hand_in) &&
        event.happened_at !== undefined &&
        event.follows === undefined;
}

export function assetEvents(saved: SavedAsset, now: Now, here: ExtensionHere, setup: Setup): Item[] {
  const told = new Told(saved, now, here, setup);
  const owner = { id: saved.id, type: 'asset', assetType: saved.text.type };
  const isCopied = copiedIn(saved);
  return Array.from(replay(saved, here, setup), (moment) =>
    isCopied(moment.event) ? [] : [told.itself(moment) ?? [], told.consequences(moment)],
  )
    .flat(2)
    .map((one) => eventItem(owner, one));
}
