/** The people on the teams of all projects here or set up on this computer, and who of them uses it. */
import { pictureOf } from '#backend/cache/made/picture.ts';
import { sortKey } from '#backend/cache/order.ts';
import { teamIn } from '#backend/files/team.ts';
import { knownOn, triedYou, type You, youOn } from '#backend/files/you.ts';
import type { User } from '#backend/rules/team.ts';
import type { Given, Taken } from '#calls/call.ts';
import type { calls } from '#calls/list.ts';
import { face, userColor } from '#calls/shapes/records.ts';
import type { Here } from './here.ts';

type Drawn = Pick<User, 'id' | 'name' | 'type' | 'color'>;
type Known = Drawn & { readonly projects: string[] };

export const shownUser = ({ id, name, type: userType, color }: Drawn) => ({
  id,
  name,
  userType,
  face: face.parse(pictureOf({ id, name, type: userType, ...(color !== undefined && { color }) })),
});

const shownYou = (you: You | undefined) => (you ? shownUser({ ...you, type: 'person' }) : null);

export const projects = (here: Here): Promise<Given<(typeof calls.projects)['gives']>> =>
  Promise.resolve(here.whyLost()).then((why) => ({
    you: shownYou(youOn(here.home)),
    projects: here.all(),
    notices: why === undefined ? [] : [why],
  }));

/** The users of a project, and the one who uses this computer. Once that one is on the team, they are called what they are called there. */
export function teamAndYou(team: readonly User[], home: string) {
  const users = team.map(shownUser);
  const { you, why } = triedYou(home);
  return { users, you: users.find(({ id }) => id === you?.id) ?? shownYou(you), whyNoYou: why };
}

/**
 * Each only once: whoever uses this computer the way it knows them, since a new name is here before it is there. All others as
 * the first project they are in says, and somebody who was the user here and is in none as they were last.
 */
export function peopleOn(here: Here): readonly Known[] {
  const [you, ...before] = knownOn(here.home).map((one): Known =>
    Object.assign({ type: 'person' as const, projects: [] }, one),
  );
  const all = new Map(you && [[you.id, you]]);
  for (const project of here.all().filter(({ state }) => state !== 'missing'))
    for (const [id, { name, type, color }] of teamIn(project.folder)) {
      if (type !== 'person') continue;
      const known = all.get(id) ?? { id, name, type, ...(color !== null && { color }), projects: [] };
      known.projects.push(project.name);
      all.set(id, known);
    }
  for (const one of before) if (!all.has(one.id)) all.set(one.id, one);
  return [...all.values()].toSorted((a, b) => (sortKey(a.name) < sortKey(b.name) ? -1 : 1));
}

export const people = (here: Here): Promise<Given<(typeof calls.people)['gives']>> =>
  Promise.resolve({
    people: peopleOn(here).map((one) => Object.assign(shownUser(one), { projects: one.projects })),
  });

/** The letters come from the name alone, so nobody has to be somebody yet. */
export const faces = (
  _here: Here,
  { name }: Taken<typeof calls.faces>,
): Promise<Given<(typeof calls.faces)['gives']>> =>
  Promise.resolve({
    faces: userColor.options.map((color) => shownUser({ id: '', name, type: 'person', color }).face),
  });
