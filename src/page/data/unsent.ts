/**
 * What is written on this page and not sent. glop keeps it, so it is in every window, and still there after all of them were
 * closed. While glop can't be reached, it is only here.
 */
import type { TRPCClient } from '@trpc/client';
import { together, type Draft as Kept } from '#calls/comments.ts';
import { draftId, type DraftId, type ProjectId, type RecordId } from '#calls/shapes/ids.ts';
import { isRefused } from './refused.ts';
import type { Router } from './router.ts';

/** An open box can be empty, or only have a spot yet. Then there is nothing to keep. */
export type Draft = { readonly [Name in 'id' | 'text' | 'spot']?: Kept[Name] | undefined };

type Client = Pick<TRPCClient<Router>, 'drafts' | 'keepDraft'>;

interface Mine {
  readonly draft: Draft;
  readonly from: Kept['from'];
  /** Who wrote what this window knew there before it wrote itself. */
  readonly was: Kept['from'] | undefined;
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
  #kept: Readonly<Record<string, Kept>> = {};
  /** What glop doesn't have, or doesn't have yet. */
  readonly #here = new Map<string, Mine>();
  readonly #going = new Set<string>();
  readonly #changes = new EventTarget();
  #failed: string | undefined;
  #isHeard = false;
  #isLeft = false;

  constructor(client: Client, of: { readonly project: ProjectId; readonly by: RecordId }) {
    this.#client = client;
    this.#of = of;
    addEventListener('pagehide', this.#handOver);
  }

  get = (place: string): Draft | undefined => this.#here.get(place)?.draft ?? this.#kept[place];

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

  /** Closes the box of what was sent at once, unless somebody wrote something else there meanwhile. */
  clear(place: string, sent: string | undefined): void {
    if (this.get(place)?.text === sent) this.#put(place, {});
  }

  leave(): void {
    this.#isLeft = true;
    removeEventListener('pagehide', this.#handOver);
  }

  /** The page closes. Only a request like this is still sent then, and glop can get it twice. */
  readonly #handOver = (): void => {
    for (const [place, mine] of this.#here) {
      if (mine.state === 'kept') continue;
      const body = JSON.stringify(this.#said(place, mine));
      fetch('/drafts', { method: 'PUT', keepalive: true, body }).catch(() => {}); // nobody is left to hear of it
    }
  };

  #said(place: string, { draft, from, was }: Mine) {
    return { ...this.#of, place, draft: keptOf(draft), from, ...(was && { was }) };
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
          this.#kept = drafts;
          for (const [place, { state }] of this.#here) if (state === 'kept' && drafts[place]) this.#here.delete(place);
        }
        this.#tell();
      },
      onError: again,
      onComplete: again,
    });
  }

  #put(place: string, draft: Draft, was = this.#here.get(place)?.was ?? this.#kept[place]?.from): void {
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
      const { now, isOther } = await this.#client.keepDraft.mutate(this.#said(place, mine));
      this.#failed = undefined;
      if (this.#here.get(place) === mine) this.#settle(place, mine, now, isOther);
      await pause(Math.min(LONGEST, (performance.now() - began) * CALMER));
    } catch (error) {
      await this.#fail(mine, error);
    } finally {
      this.#going.delete(place);
    }
    void this.#save(place);
  }

  #settle(place: string, mine: Mine, now: Kept | null, isOther: boolean): void {
    const { draft } = mine;
    if (now && isOther) {
      this.#put(place, { ...draft, text: together(draft.text ?? '', now.text) }, now.from);
      return;
    }
    const { [place]: _, ...rest } = this.#kept;
    this.#kept = now ? { ...rest, [place]: now } : rest;
    mine.state = 'kept';
    if (now || isWritten(draft) || isClosed(draft)) this.#here.delete(place); // all but an empty box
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
