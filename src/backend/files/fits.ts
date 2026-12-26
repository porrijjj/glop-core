/** Whether this glop may change a project, by the text of its project.json. */
import { project } from './formats.ts';
import { whyOther } from './generation.ts';
import { PROJECT } from './places.ts';
import { Problems } from './problems.ts';
import { NotSaved } from './write.ts';

type Says = () => string;

/** Refuses a project that another glop saved. */
export function refuseOther(says: Says): void {
  const why = whyOther(says);
  if (why !== undefined) throw new NotSaved(why);
}

/** Refuses while nobody can read what the project says. */
export function refuseUnknown(says: Says): void {
  const problems = new Problems();
  if (problems.read(project, { text: says }, PROJECT)) return;
  const why = problems.all.find(({ isLost }) => isLost)?.why.replaceAll('\n', ', ');
  throw new NotSaved(`Nothing was saved because of ${PROJECT}: ${why}`);
}
