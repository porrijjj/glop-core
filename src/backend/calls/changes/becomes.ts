/** Whom somebody on this computer becomes with what they say. */
import { Refused } from '#backend/cache/refused.ts';
import type { Here } from '#backend/calls/here.ts';
import { peopleOn } from '#backend/calls/people.ts';
import { newId } from '#backend/files/ids.ts';
import type { You } from '#backend/files/you.ts';
import { faceOf, unclear, userNamed } from '#backend/rules/team.ts';
import type { Taken } from '#calls/call.ts';
import type { you as definition } from '#calls/projects.ts';
import { userColor } from '#calls/shapes/records.ts';

/** Somebody who is on the team of a project here, or was set up on this computer. */
function personCalled(here: Here, called: string) {
  const people = peopleOn(here);
  const [why] = unclear(people, called);
  if (why !== undefined) throw new Refused(why);
  const person = userNamed(people, called);
  if (person) return person;
  const names = people.map(({ name }) => name).join(', ');
  throw new Refused(
    names === ''
      ? 'No existing users found in projects opened or created in glop on this computer. Open a project first, or set up a new user with your name'
      : `No existing user named ${called}. Use ${names}`,
  );
}

/** Gives how to tell it from who they were before. */
export function becomes(here: Here, { name, color, as }: Taken<typeof definition>): (before: You | undefined) => You {
  const person = as === undefined ? undefined : personCalled(here, as);
  return (before) => {
    const known = person ?? before;
    const [id, called] = [known?.id ?? newId(), name ?? known?.name];
    if (called === undefined) throw new Refused('No user is set up on this computer yet. Provide your name');
    return {
      id,
      name: called,
      color: color ?? known?.color ?? userColor.parse(faceOf({ id, name: called }).color),
    };
  };
}
