/** For tests: glop itself, about a copy of the example with as many more tasks as wanted. Nothing else in the page knows the backend. */
import { putCopies, takeCopies } from '#backend/cache/sample-copies.ts';
import { Here } from '#backend/calls/here.ts';
import { newId } from '#backend/files/ids.ts';
import { put } from '#backend/files/sample.ts';
import { projectId } from '#calls/shapes/ids.ts';
import { copyExample } from '#scripts/example.ts';
import { served } from './served.ts';
import { beNobody, beTheo } from './you.ts';

/** What answers each call. A test can put something else in its place before glop starts, such as an answer that comes late. */
export { does } from '#backend/calls/list.ts';
export { Refused } from '#backend/calls/refusal.ts';

/** Records of the example. */
export const EXAMPLE = {
  harbor: 'kgwv82q2q8',
  lanterns: 'gx8vtnqh27',
  lantern: 's8ppdvd837',
  untagged: 'hhjmfx64vb',
  rocks: 'cnbdxt8tkp',
  iris: 'n2jvrdrb7r',
};
export const project = projectId.parse('saltport');

/** What each tab has besides its ID. */
const page = (id: string, tabs: Readonly<Record<string, object>>) => ({
  id,
  name: id,
  icon: 'task',
  tabs: Object.entries(tabs).map(([own, more]) =>
    Object.assign({ id: own, name: own, icon: 'task', sort: '-at' }, more),
  ),
});
const PAGES = [
  page('overview', {
    'open-work': { data: 'work', filter: { 'status-category': 'open' } },
    assets: { data: 'assets' },
  }),
  page('tasks', {
    all: { data: 'tasks', views: ['list'] },
    statuses: { data: 'tasks', views: ['grid'], group: 'status' },
  }),
];

/** With this many tasks more than the example has, Task 1 the newest. Whoever uses this computer is Theo. */
export async function glopWith(count = 0) {
  const { root, home, finds, remove } = copyExample({ isDrawn: false });
  put(root, 'glop/pages.json', JSON.stringify({ format: 1, pages: PAGES }));
  beTheo(home);
  const here = new Here([{ id: project, folder: root }], finds, home);
  await here.look(project);
  let clock = Date.now();
  const saved = (ids: readonly string[], names: readonly string[]) => {
    const all = names.map((name, i) => ({ id: ids[i] ?? '', name, at: new Date((clock += 1000)) }));
    putCopies(root, EXAMPLE.rocks, all);
  };
  const ids = Array.from({ length: count }, newId);
  saved(
    ids.toReversed(),
    ids.map((_, i) => `Task ${count - i}`),
  );
  const added: string[] = [];

  return {
    /** Those of Task 1, Task 2 and so on. */
    ids,
    /** New tasks, one after the other but all at once. */
    add: (...names: readonly string[]) => {
      const own = names.map(newId);
      added.push(...own);
      saved(own, names);
    },
    /** Takes those away again. */
    undo: () => takeCopies(root, added.splice(0)),
    /** Changes Task 1, Task 2 or so, so it is the newest. */
    toTop: (n: number) => saved([ids[n - 1] ?? ''], [`Task ${n}`]),
    beTheo: () => beTheo(home),
    beNobody: () => beNobody(home),
    /** Lets the page in at any free port, or at this one. */
    start: (port?: number) => served(here, port),
    close: () => {
      here.close();
      remove();
    },
  };
}
