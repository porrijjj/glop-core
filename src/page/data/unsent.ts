/**
 * What is written on this page and not sent. glop keeps it, so it is in every window, and still there after all of them were
 * closed. While glop can't be reached, it is only here.
 */
import type { TRPCClient } from '@trpc/client';
import type { Draft as Kept } from '#calls/comments.ts';
import type { ProjectId, RecordId } from '#calls/shapes/ids.ts';
import { isRefused } from './refused.ts';
import type { Router } from './router.ts';

/** An open box can be empty, or only have a spot yet. Then there is nothing to keep. */
export type Draft = { readonly [Name in keyof Kept]?: Kept[Name] | undefined };

type Client = Pick<TRPCClient<Router>, 'drafts' | 'keepDraft'>;

interface Mine {
  readonly draft: Draft;
  /** All that glop can know of it from this window. Anything else is from another one. */
  readonly was: string[];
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

const isWritten = ({ text = '' }: Draft) => text.trim() !== '';
const isClosed = (draft: Draft) => Object.values(draft).every((one) => one === undefined);
/** What there is to keep, if there is something. */
const keptOf = ({ text = '', spot, sent }: Draft): Kept | null =>
  text.trim() === '' ? null : { text, ...(spot && { spot }), ...(sent && { sent }) };

/** All that one user writes in one project. */
export class Unsent {
  readonly #client: Client;
  readonly #of: { readonly project: ProjectId; readonly by: RecordId };
  #kept: Readonly<Record<string, Draft>> = {};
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

  /** `isNow` is for what has to be with glop before whatever is sent next. */
  change(place: string, part: Draft, isNow = false): void {
    this.#put(place, { ...this.get(place), ...part }, this.#was(place), isNow);
  }

  /** Forgets what was sent, unless somebody wrote something else there meanwhile. */
  clear(place: string, sent: string | undefined): void {
    if (this.get(place)?.text === sent) this.#put(place, {}, this.#was(place));
  }

  leave(): void {
    this.#isLeft = true;
    removeEventListener('pagehide', this.#handOver);
  }

  /** The page closes. Only a request like this is still sent then, and glop can get it twice. */
  readonly #handOver = (): void => {
    for (const [place, { draft, was, state }] of this.#here) {
      if (state === 'kept') continue;
      const body = JSON.stringify({ ...this.#of, place, was, draft: keptOf(draft) });
      fetch('/drafts', { method: 'PUT', keepalive: true, body }).catch(() => {}); // nobody is left to hear of it
    }
  };

  #was(place: string): string[] {
    const mine = this.#here.get(place);
    if (mine) return mine.was;
    const text = this.#kept[place]?.text;
    return text === undefined ? [] : [text];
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

  #put(place: string, draft: Draft, was: string[], isNow = false): void {
    this.#here.set(place, { draft, was, state: 'new' });
    this.#tell();
    if (isNow || !this.#going.has(place)) void this.#save(place);
  }

  /** One at a time, so only the last words wait while glop is slow or can't be reached. */
  async #save(place: string): Promise<void> {
    const mine = this.#here.get(place);
    if (mine?.state !== 'new' || this.#isLeft) return;
    const { was } = mine;
    const draft = keptOf(mine.draft);
    mine.state = 'sent';
    if (draft) was.push(draft.text); // glop can have it also when its answer is lost
    this.#going.add(place);
    const began = performance.now();
    try {
      const { other } = await this.#client.keepDraft.mutate({ ...this.#of, place, was, draft });
      this.#failed = undefined;
      if (this.#here.get(place) === mine) this.#settle(place, mine, draft, other);
      await pause(Math.min(LONGEST, (performance.now() - began) * CALMER));
    } catch (error) {
      await this.#fail(mine, error);
    } finally {
      this.#going.delete(place);
    }
    void this.#save(place);
  }

  #settle(place: string, mine: Mine, draft: Kept | null, other: Kept | undefined): void {
    if (other && draft) {
      // Both stay, one below the other
      this.#put(place, { spot: draft.spot, text: `${draft.text}\n\n${other.text}` }, [other.text]);
      return;
    }
    const { [place]: _, ...rest } = this.#kept;
    const now = other ?? draft;
    this.#kept = now ? { ...rest, [place]: now } : rest;
    mine.state = 'kept';
    if (now || isClosed(mine.draft)) this.#here.delete(place);
    this.#tell();
  }

  /** What glop refused waits for another change, and anything else is tried again. */
  async #fail(mine: Mine, error: unknown): Promise<void> {
    if (error instanceof Error && isRefused(error)) {
      this.#failed = error.message;
      this.#tell();
      return;
    }
    await pause(AGAIN);
    mine.state = 'new';
  }
}
