/** The one connection to glop, and what is held of its answers. */
import { QueryClient, type Query } from '@tanstack/react-query';
import { createTRPCClient, createWSClient, routerType, TRPCClientError, wsLink } from '@trpc/client';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
import { createContext, use, useSyncExternalStore } from 'react';
import type { ProjectId, RecordId } from '#calls/shapes/ids.ts';
import { isRefused } from './refused.ts';
import type { Router } from './router.ts';
import { Unsent } from './unsent.ts';

/** All that is sent is plain JSON already. */
const asIs = { serialize: (data: unknown) => data, deserialize: (data: unknown) => data };

const wait = (tries: number) => Math.min(250 * 2 ** tries, 2000);

/** Why something could not be sent. Whatever is sent has an ID or says all of it, so glop never does it twice. */
export const whyNot = (error: { readonly message: string }) =>
  error instanceof TRPCClientError && !isRefused(error) ? 'Could not reach glop. Try again.' : error.message;

export function connect(address: string) {
  const socket = createWSClient({
    url: address,
    retryDelayMs: wait,
    // One that says nothing any more is closed and opened again
    keepAlive: { enabled: true, intervalMs: 10_000, pongTimeoutMs: 10_000 },
  });
  const client = createTRPCClient({
    router: routerType<Router>(),
    links: [wsLink({ client: socket, transformer: asIs })],
  });
  const queries = new QueryClient({
    defaultOptions: {
      queries: {
        networkMode: 'always', // glop is on this computer, so it doesn't matter whether that is online
        staleTime: Infinity, // glop says when something has changed
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        retry: (_, error) => !isRefused(error),
        retryDelay: wait,
      },
      mutations: { networkMode: 'always' },
    },
  });
  const unsent = new Map<string, Unsent>();
  return {
    client,
    queries,
    /** What a user writes in a project. */
    unsentBy: (by: RecordId, project: ProjectId) => {
      const name = JSON.stringify([by, project]);
      const known = unsent.get(name) ?? new Unsent(client, { by, project });
      unsent.set(name, known);
      return known;
    },
    ask: createTRPCOptionsProxy<Router>({ client, queryClient: queries }),
    refresh: refresher(queries),
    refusals: keepRefusals(queries),
    state: socket.connectionState,
    close: () => {
      for (const one of unsent.values()) one.leave();
      return socket.close();
    },
  };
}

export type Connection = ReturnType<typeof connect>;
export type Client = Connection['client'];

/**
 * Asks again for whatever is on screen and isn't from this version, or doesn't say from which it is. What isn't on screen
 * follows when it is shown.
 */
function refresher(queries: QueryClient) {
  const cache = queries.getQueryCache();
  const missed = new Set<string>(); // was on its way when a new version came, so it may be from before
  let now: string;

  const old = ({ state: { data, status, fetchStatus } }: Query) => {
    if (fetchStatus !== 'idle' || (data === undefined && status !== 'error')) return false;
    return (
      status === 'error' || typeof data !== 'object' || data === null || !('version' in data) || data.version !== now
    );
  };
  // All in one go, because each goes through everything that is held
  const again = (which: (query: Query) => boolean) => void queries.invalidateQueries({ predicate: which });
  cache.subscribe(({ type, query: { queryHash, state } }) => {
    if (type === 'removed') missed.delete(queryHash);
    if (type === 'updated' && state.fetchStatus === 'idle' && missed.delete(queryHash)) {
      again((query) => query.queryHash === queryHash && old(query));
    }
  });
  return (version: string) => {
    now = version;
    for (const { queryHash, state } of cache.getAll()) if (state.fetchStatus !== 'idle') missed.add(queryHash);
    again(old);
  };
}

/**
 * What is on screen from before, because glop refused to bring it up to date. A question with `told` in its `meta` is left
 * out, since what asked it says so in its own place.
 */
function keepRefusals(queries: QueryClient) {
  const all = new Map<string, Error>();
  const changes = new EventTarget();
  queries.getQueryCache().subscribe(({ query }) => {
    const { queryHash, state, meta } = query;
    const shown = state.data !== undefined && query.getObserversCount() > 0;
    const error: unknown = shown && meta?.['told'] !== true ? state.error : null;
    if (error instanceof Error === all.has(queryHash)) return;
    if (error instanceof Error) all.set(queryHash, error);
    else all.delete(queryHash);
    changes.dispatchEvent(new Event('change'));
  });
  return {
    subscribe: (changed: () => void) => {
      changes.addEventListener('change', changed);
      return () => changes.removeEventListener('change', changed);
    },
    first: () => all.values().next().value,
  };
}

export const ConnectionContext = createContext<Connection | null>(null);

export function useConnection() {
  const connection = use(ConnectionContext);
  if (!connection) throw new Error('Nothing here is inside a ConnectionContext');
  return connection;
}

/** Whether glop can't be reached, as opposed to not yet. */
export function useLost() {
  const { state } = useConnection();
  return useSyncExternalStore(
    (changed) => {
      const watching = state.subscribe({ next: changed });
      return () => watching.unsubscribe();
    },
    () => state.get().state === 'connecting' && state.get().error !== null,
  );
}

/** Why something on screen may be old although glop can be reached. */
export function useRefused() {
  const { refusals } = useConnection();
  return useSyncExternalStore(refusals.subscribe, refusals.first);
}
