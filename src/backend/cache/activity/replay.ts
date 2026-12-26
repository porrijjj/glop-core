/** Goes through everything that happened to an asset, and says after each event where its steps stood. */
import type { ExtensionHere, Setup } from '#backend/cache/setup.ts';
import { assetAfter } from '#backend/files/current.ts';
import { History } from '#backend/files/history.ts';
import type { SavedAsset } from '#backend/files/read.ts';
import { assetStatus } from '#backend/rules/asset.ts';
import { Invalid } from '#backend/rules/invalid.ts';
import { workflowThen, type WorkflowProgress } from '#backend/rules/steps.ts';

type Event = SavedAsset['events'][number];

/** Where an asset stood. */
interface Then {
  /** Its status, unless somebody canceled it. */
  readonly status: string | undefined;
  readonly steps: ReadonlyMap<string, WorkflowProgress>;
  /** Those with files handed in. Only about them a new status is news. */
  readonly handedIn: ReadonlySet<string>;
}

const NOTHING: Then = { status: undefined, steps: new Map(), handedIn: new Set() };

/** What can change where a step stands. */
const MOVES: ReadonlySet<Event['what']> = new Set(['created', 'live', 'handed in', 'validated', 'reviewed']);

export interface Moment {
  readonly event: Event;
  readonly before: Then;
  readonly after: Then;
  /** Everything up to and with this event. Good only until the next one. */
  readonly history: History;
}

export function* replay(saved: SavedAsset, { types }: ExtensionHere, { team }: Pick<Setup, 'team'>): Generator<Moment> {
  const type = types.get(saved.text.type);
  const history = new History();
  let before = NOTHING;
  for (const event of saved.events) {
    history.add(event);
    const after = MOVES.has(event.what) ? standing() : before;
    yield { event, before, after, history };
    before = after;
  }

  /** With the files as they were handed in. Nowhere when its plan can't be followed. */
  function standing(): Then {
    if (!type) return NOTHING;
    try {
      const { asset } = assetAfter(type, saved, team, history);
      const steps = workflowThen(type, asset);
      const own = Array.from(steps);
      return {
        status: assetStatus(type, asset, steps).status,
        steps: new Map(own.map(([key, { workflow }]) => [key, workflow])),
        handedIn: new Set(own.filter(([, { step }]) => step.files).map(([key]) => key)),
      };
    } catch (error) {
      if (error instanceof Invalid) return NOTHING;
      throw error;
    }
  }
}
