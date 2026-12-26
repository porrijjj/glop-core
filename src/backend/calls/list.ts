/** What does each call, under the same name. */
import type { Kind } from '#calls/call.ts';
import { asks } from './asks.ts';
import { changes } from './changes/list.ts';
import type { All, Does } from './does.ts';
import { drafts } from './drafts.ts';
import type { Here } from './here.ts';
import { watch } from './watch.ts';

export const does: Does<Kind> = { ...asks, ...changes, drafts, watch };

/** The same for whoever hands on what they were given. They check it with the definition of the call. */
export const doing = <Name extends keyof All>(name: Name) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- it only forgets what the call takes
  does[name] as (here: Here, takes: unknown, left?: AbortSignal) => ReturnType<(typeof does)[Name]>;
