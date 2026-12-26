/** What changes something on this computer before there is anything in a project. */
import { begin } from '#backend/files/begin.ts';
import { isProject } from '#backend/files/look.ts';
import { whyNoProject } from '#backend/files/why-no-project.ts';
import { Refused } from '#backend/calls/refusal.ts';
import type { Does } from '#backend/calls/does.ts';
import { keepDraft } from '#backend/calls/drafts.ts';
import type { Here } from '#backend/calls/here.ts';
import { you } from './you.ts';

function opened(here: Here, project: string) {
  const folder = here.chosen(project) ?? here.folder(project);
  if (isProject(folder)) return { project: here.remember(folder) };
  const why = whyNoProject(folder);
  if (why !== undefined) throw new Refused(why);
  return { project: null };
}

/** An agent often can't write anywhere but in the project. That is there all the same, and gets on the list once somebody opens it. */
function listed(here: Here, project: string): string {
  try {
    return here.remember(here.folder(project));
  } catch {
    return project;
  }
}

export const ofComputer: Pick<Does<'change'>, 'open' | 'init' | 'you' | 'keepDraft'> = {
  open: (here, { project }) => Promise.try(opened, here, project),
  init: (here, { project, name }) => {
    const chosen = here.chosen(project);
    begin(chosen ?? here.folder(project), name);
    const id = chosen === undefined ? listed(here, project) : here.remember(chosen);
    return here.ask(id, ({ version, setup }) => ({ version, project: id, name: setup.name }));
  },
  you,
  keepDraft,
};
