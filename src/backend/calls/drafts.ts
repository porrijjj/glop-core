/** Keeps what somebody writes until they send it, and tells every window of it. */
import { isSavedAs } from '#backend/cache/kept.ts';
import { draftsChanged, draftsOn, type IsSaved, keepDraft as keep } from '#backend/files/drafts.ts';
import { youOn } from '#backend/files/you.ts';
import type { Given, Taken } from '#calls/call.ts';
import type { drafts as all, keepDraft as definition } from '#calls/comments.ts';
import type { Here } from './here.ts';
import { pause } from './patience.ts';
import { refusalIn, Refused } from './refusal.ts';

/** So what somebody writes in one window is in the other before they are. */
const PAUSE = 200;

/** Asks something that depends on which drafts were sent. In a project that nobody has opened yet, none was. */
const besides = <Of>(here: Here, project: string, question: (isSaved: IsSaved) => Of): Promise<Of> =>
  here.open.includes(project)
    ? here.ask(project, ({ db, items }) => {
        const folderOf = (place: string) => items.named(place.split('/')[1] ?? '')?.row.place;
        return question((place, id) => isSavedAs(db, folderOf(place) ?? '', id));
      })
    : Promise.resolve(question(() => false));

/** Only those of the user this computer has now, since another one may have used it before. */
async function draftsOf(here: Here, { project, by }: Taken<typeof all>): Promise<Given<(typeof all)['gives']>> {
  const { home } = here;
  try {
    if (youOn(home)?.id !== by) return { drafts: {} };
    return { drafts: await besides(here, project, (isSaved) => draftsOn(home, { project, user: by }, isSaved)) };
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
    // One can be saved and sent between two looks, and the window it is from still shows what it heard when it was saved
    const changed = draftsChanged(here.home);
    const now = await draftsOf(here, takes);
    const said = JSON.stringify([changed, now]);
    if (said !== told) yield now;
    told = said;
    await pause(PAUSE);
  }
}

function kept(here: Here, { project, by, place, ...written }: Taken<typeof definition>) {
  here.folder(project); // or it is none of this computer
  return besides(here, project, (isSaved) => ({
    now: keep(here.home, { project, user: by, place }, written, isSaved),
  }));
}

export async function keepDraft(
  here: Here,
  takes: Taken<typeof definition>,
): Promise<Given<(typeof definition)['gives']>> {
  try {
    return await kept(here, takes);
  } catch (error) {
    if (refusalIn(error) !== undefined) throw error;
    throw new Refused('An unexpected error occurred while saving your draft', undefined, { cause: error });
  }
}
