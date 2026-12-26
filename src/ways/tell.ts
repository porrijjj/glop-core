/** How a command talks to the glop that answers the page already, or finds out that there is none. */
import { request } from 'node:http';
import type { IncomingMessage, OutgoingHttpHeaders } from 'node:http';
import { text } from 'node:stream/consumers';
import { z } from 'zod';
import type { Serving } from '#backend/calls/at-home.ts';
import { isSame, proofOf } from './proof.ts';

/**
 * `/open` gives an address that lets one browser in to the project in `folder`, and `/find` the full path of the file that the
 * page gets `at` an address. `/choose` gives an ID with which the page can open that folder, `/leave` says that the app was
 * closed, and `/end` makes room for a newer glop. `/wait` is only answered when somebody has asked for that, and breaks off
 * when glop ends in any other way.
 */
export const asked = z.strictObject({ folder: z.string().optional(), at: z.string().optional() });
const answered = z.object({
  /** Which glop it is. */
  version: z.string(),
  address: z.string().optional(),
  id: z.string().optional(),
  /** None when it isn't there. */
  file: z.string().optional(),
  /** Why it didn't do it. */
  refused: z.string().optional(),
});
export type Asked = z.infer<typeof asked>;
export type Answered = z.infer<typeof answered>;

/** Where it gives something new, and the header with which that comes back. With it, nobody can say again what they heard. */
export const ONCE = 'once';
export const PROOF = 'proof';

/** It answers at once, unless it reads something large right now. */
const PATIENCE = 15_000;

async function send(port: number, what: string, patience: number, content = '', headers: OutgoingHttpHeaders = {}) {
  const { promise, resolve, reject } = Promise.withResolvers<IncomingMessage>();
  request(`http://127.0.0.1:${port}/${what}`, {
    method: 'POST',
    agent: false, // never through a proxy
    headers,
    ...(patience !== Infinity && { signal: AbortSignal.timeout(patience) }),
  })
    .on('response', resolve)
    .on('error', reject)
    .end(content);
  const response = await promise;
  return { said: await text(response), proof: String(response.headers[PROOF]) };
}

/** None when nobody is there, or another program. That one learns nothing it could use, and nobody believes it. */
export async function tell(
  { port, secret }: Serving,
  what: 'open' | 'find' | 'choose' | 'wait' | 'leave' | 'end',
  asks: Asked = {},
  patience = PATIENCE,
): Promise<Answered | undefined> {
  try {
    const { said: once } = await send(port, ONCE, PATIENCE);
    const content = JSON.stringify(asks);
    const { said, proof } = await send(port, what, patience, content, {
      [ONCE]: once,
      [PROOF]: proofOf(secret, what, once, content),
    });
    return isSame(proof, proofOf(secret, 'answer', once, said)) ? answered.parse(JSON.parse(said)) : undefined;
  } catch {
    return undefined;
  }
}
