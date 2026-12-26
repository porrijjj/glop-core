/** Keeps what somebody writes until they send it, and tells every window of it. */
import { draftsOn, keepDraft as keep } from '#backend/files/drafts.ts';
import { youOn } from '#backend/files/you.ts';
import type { Given, Taken } from '#calls/call.ts';
import type { drafts as all, keepDraft as definition } from '#calls/comments.ts';
import type { Here } from './here.ts';
import { pause } from './patience.ts';
import { refusalIn } from './refusal.ts';

/** So what somebody writes in one window is in the other before they are. */
const PAUSE = 200;

/** Only those of the user this computer has now, since another one may have used it before. */
function draftsOf({ home }: Here, { project, by }: Taken<typeof all>): Given<(typeof all)['gives']> {
  try {
    return { drafts: youOn(home)?.id === by ? draftsOn(home, { project, user: by }) : {} };
  } catch (error) {
    const why = refusalIn(error);
    if (why === undefined) throw error;
    return { drafts: {}, why };
  }
}

/** It looks again and again, because a command can change who uses this computer. */
export async function* drafts(
  here: Here,
  takes: Taken<typeof all>,
  left?: AbortSignal,
): AsyncGenerator<Given<(typeof all)['gives']>> {
  let told: string | undefined;
  const isLeft = () => left?.aborted === true;
  while (!isLeft()) {
    const now = draftsOf(here, takes);
    const said = JSON.stringify(now);
    if (said !== told) yield now;
    told = said;
    await pause(PAUSE);
  }
}

function kept(here: Here, { project, by, place, was, draft }: Taken<typeof definition>) {
  here.folder(project); // or it is none of this computer
  const other = keep(here.home, { project, user: by, place }, was, draft);
  return other ? { other } : {};
}

export const keepDraft = (here: Here, takes: Taken<typeof definition>): Promise<Given<(typeof definition)['gives']>> =>
  Promise.try(kept, here, takes);
