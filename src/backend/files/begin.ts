/** Makes a project out of a folder. */
import { basename, resolve } from 'node:path';
import { Change } from './change.ts';
import { atOnce } from './flushed.ts';
import { WORK } from './first-page.ts';
import * as formats from './formats.ts';
import { GENERATION } from './generation.ts';
import { locked } from './lock.ts';
import * as places from './places.ts';
import { whyNoProject } from './why-no-project.ts';
import { inWords, NotSaved, settle, writeAll } from './write.ts';

/** Where agents look first, whoever made them. */
const AGENTS = 'AGENTS.md';
const LINE = `This project uses glop for its tasks and assets, so start with \`glop guide\`. If \`glop\` is missing, https://github.com/porrijjj/glop says how to get it. Then run \`glop install\`.`;

/** What a task goes through. A project can change these like any other of its lists. */
const STATUSES: formats.Statuses['statuses'] = [
  { id: 'to-do', name: 'To do', category: 'to-do' },
  { id: 'in-progress', name: 'In progress', category: 'in-progress' },
  { id: 'in-review', name: 'In review', category: 'in-progress', hollow: true },
  { id: 'done', name: 'Done', category: 'done' },
  { id: 'canceled', name: 'Canceled', category: 'canceled' },
];

/** Without a name it is called like its folder. Nothing that is there is changed, except that AGENTS.md gets one more line. */
export function begin(folder: string, name = basename(resolve(folder))): void {
  const refuse = () => {
    const why = whyNoProject(folder);
    if (why !== undefined) throw new NotSaved(why);
  };
  refuse(); // before anything is written for the lock
  inWords(folder, () =>
    locked(folder, () => {
      settle(folder);
      refuse();
      const all = new Change(folder);
      all.add(formats.project, places.PROJECT, { generation: GENERATION, name, extensions: [] });
      all.add(formats.statuses, places.STATUSES, { statuses: STATUSES });
      all.add(formats.properties, places.PROPERTIES, { properties: [] });
      all.add(formats.pages, places.PAGES, { pages: [WORK] });
      all.keep(places.HOME, 'the project');
      all.addLine(AGENTS, LINE);
      atOnce(writeAll(folder, all.copies, all.writes));
    }),
  );
}
