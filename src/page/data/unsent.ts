/**
 * What is written on this page and not sent. glop keeps it, so it is in every window, and still there after all of them were
 * closed. While glop can't be reached, it is only here.
 */
import type { TRPCClient } from '@trpc/client';
import type { Draft as Kept } from '#calls/comments.ts';
import { draftId, type DraftId, type ProjectId, type RecordId } from '#calls/shapes/ids.ts';
import { isRefused } from './refused.ts';
import type { Router } from './router.ts';

/** An open box can be empty, or only have a spot yet. Then there is nothing to keep. */
export type Draft = { readonly [Name in 'id' | 'text' | 'spot']?: Kept[Name] | undefined };

type Client = Pick<TRPCClient<Router>, 'drafts' | 'keepDraft'>;

/** What glop has at one place. */
interface Known {
  readonly draft: Draft;
  /** Who wrote it. */
  readonly was: readonly Kept['from'][];
}
/** Those that several windows wrote without knowing of each other stand one below the other. */
const knownIn = (all: readonly Kept[]): Known => ({
  draft: { id: all[0]?.id, text: all.map(({ text }) => text).join('\n\n'), spot: all.find(({ spot }) => spot)?.spot },
  was: all.map(({ from }) => from),
});

interface Mine {
  readonly draft: Draft;
  readonly from: Kept['from'];
  readonly was: Known['was'];
  state: 'new' | 'sent' | 'kept';
}

/** How long until something is tried again. */
const AGAIN = 1000;
/** How much longer than it takes to keep something it then rests, so a slow disk never keeps all of glop waiting. */
const CALMER = 4;
/** One slow moment must not hold back the next words for long. */
const LONGEST = 200;

const pause = (time: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, time);
  });

const LETTERS = '23456789bcdfghjkmnpqrstvwxz';
const newId = (): DraftId =>
  draftId.parse(
    Array.from(crypto.getRandomValues(new Uint32Array(10)), (one) => LETTERS[one % LETTERS.length]).join(''),
  );

const isWritten = ({ text = '' }: Draft) => text.trim() !== '';
const isClosed = ({ text, spot }: Draft) => (text ?? spot) === undefined;
/** What there is to keep, if there is something. */
const keptOf = ({ id, text = '', spot }: Draft): Omit<Kept, 'from'> | null =>
  id === undefined || text.trim() === '' ? null : { id, text, ...(spot && { spot }) };

/** All that one user writes in one project. */
export class Unsent {
  readonly #client: Client;
  readonly #of: { readonly project: ProjectId; readonly by: RecordId };
  readonly #window: string = newId();
  #turn = 0;
  #kept: ReadonlyMap<string, Known> = new Map();
  /** What glop doesn't have, or doesn't have yet. */
  readonly #here = new Map<string, Mine>();
  readonly #going = new Set<string>();
  /** What this window has sent. */
  readonly #sent = new Set<string | undefined>();
  readonly #changes = new EventTarget();
  #failed: string | undefined;
  #isHeard = false;
  #isLeft = false;

  constructor(client: Client, of: { readonly project: ProjectId; readonly by: RecordId }) {
    this.#client = client;
    this.#of = of;
    addEventListener('pagehide', this.#handOver);
    if (window.glop) addEventListener('beforeunload', this.#stay); // a browser would ask a question of its own
  }

  get = (place: string): Draft | undefined => this.#here.get(place)?.draft ?? this.#kept.get(place)?.draft;

  isWritten = (place: string): boolean => isWritten(this.get(place) ?? {});

  /** Why glop doesn't keep what is written there. */
  failed = (place: string): string | undefined => (this.isWritten(place) ? this.#failed : undefined);

  listen = (changed: () => void): (() => void) => {
    if (!this.#isHeard) this.#hear();
    this.#isHeard = true;
    this.#changes.addEventListener('change', changed);
    return () => this.#changes.removeEventListener('change', changed);
  };

  change(place: string, part: Omit<Draft, 'id'>): void {
    const { id = newId(), text, spot } = this.get(place) ?? {};
    this.#put(place, { id, text, spot, ...part });
  }

  /** So glop has what is about to be sent as one draft. */
  gather(place: string): void {
    this.#sent.add(this.get(place)?.text);
    if (!this.#here.has(place) && (this.#kept.get(place)?.was.length ?? 0) > 1) this.change(place, {});
  }

  /** Closes the box of what was sent at once, unless somebody wrote something else there meanwhile. */
  clear(place: string, sent: string | undefined): void {
    if (this.get(place)?.text === sent) this.#put(place, {});
  }

  leave(): void {
    this.#isLeft = true;
    removeEventListener('pagehide', this.#handOver);
    removeEventListener('beforeunload', this.#stay);
  }

  /** The app only closes its window once glop has everything. */
  readonly #stay = (event: Event): void => {
    if (!this.#here.values().some(({ draft, state }) => state !== 'kept' && isWritten(draft))) return;
    window.glop?.unkept(this.#failed);
    event.preventDefault();
  };

  /** The page closes. Only a request like this is still sent then, and glop can get it twice. */
  readonly #handOver = (): void => {
    for (const [place, mine] of this.#here) {
      if (mine.state === 'kept') continue;
      const body = JSON.stringify(this.#said(place, mine));
      fetch('/drafts', { method: 'PUT', keepalive: true, body }).catch(() => {}); // nobody is left to hear of it
    }
  };

  #said(place: string, { draft, from, was }: Mine) {
    return { ...this.#of, place, draft: keptOf(draft), from, was: [...was] };
  }

  #tell(): void {
    this.#changes.dispatchEvent(new Event('change'));
  }

  #hear(): void {
    if (this.#isLeft) return;
    const again = () => setTimeout(() => this.#hear(), AGAIN);
    this.#client.drafts.subscribe(this.#of, {
      onData: ({ drafts, why }) => {
        this.#failed = why;
        if (why === undefined) {
          this.#kept = new Map(Object.entries(drafts).map(([place, all]) => [place, knownIn(all)]));
          for (const [place, { state }] of this.#here)
            if (state === 'kept' && this.#kept.has(place)) this.#here.delete(place);
        }
        this.#tell();
      },
      onError: again,
      onComplete: again,
    });
  }

  #put(place: string, draft: Draft): void {
    const { was } = this.#here.get(place) ?? this.#kept.get(place) ?? { was: [] };
    this.#here.set(place, { draft, was, from: { window: this.#window, turn: (this.#turn += 1) }, state: 'new' });
    this.#tell();
    if (!this.#going.has(place)) void this.#save(place);
  }

  /** One at a time, so only the last words wait while glop is slow or can't be reached. */
  async #save(place: string): Promise<void> {
    const mine = this.#here.get(place);
    if (mine?.state !== 'new' || this.#isLeft) return;
    mine.state = 'sent';
    this.#going.add(place);
    const began = performance.now();
    try {
      const { now } = await this.#client.keepDraft.mutate(this.#said(place, mine));
      this.#failed = undefined;
      if (this.#here.get(place) === mine) this.#settle(place, mine, now);
      await pause(Math.min(LONGEST, (performance.now() - began) * CALMER));
    } catch (error) {
      await this.#fail(mine, error);
    } finally {
      this.#going.delete(place);
    }
    void this.#save(place);
  }

  #settle(place: string, mine: Mine, now: readonly Kept[]): void {
    const kept = new Map(this.#kept);
    if (now.length > 0) kept.set(place, knownIn(now));
    else kept.delete(place);
    this.#kept = kept;
    mine.state = 'kept';
    // An empty box stays, and so does what only another window has sent, since somebody is still writing here
    const { text } = mine.draft;
    if (now.length > 0 || isClosed(mine.draft) || (isWritten(mine.draft) && this.#sent.has(text)))
      this.#here.delete(place);
    this.#tell();
  }

  /** It is tried again, also when glop refused it, since somebody can put that right. */
  async #fail(mine: Mine, error: unknown): Promise<void> {
    if (error instanceof Error && isRefused(error)) {
      this.#failed = error.message;
      this.#tell();
    }
    await pause(AGAIN);
    mine.state = 'new';
  }
}
