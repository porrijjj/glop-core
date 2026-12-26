/** One project, and what it says until that is there. */
import { useMemo } from 'react';
import { useLost } from '#page/data/connection.ts';
import { ProjectContext, useSetup } from '#page/data/project.ts';
import type { Gives } from '#page/data/router.ts';
import { Alone } from './alone.tsx';
import { ForFiles } from './for-files.tsx';
import { Frame } from './frame.tsx';
import { NOT_RUNNING } from './no-answer.tsx';
import { Start } from './start.tsx';

type Projects = Gives<'projects'>;
interface Props {
  id: Projects['projects'][number]['id'];
  name: string;
  you: NonNullable<Projects['you']>;
}

export function Project({ id, name, you }: Props) {
  const { setup, error, stopped, read } = useSetup(id);
  const lost = useLost();
  const project = useMemo(() => setup && { id, setup, you }, [id, setup, you]);
  if (project) {
    return (
      <ProjectContext value={project}>
        <ForFiles project={project.id} setup={project.setup}>
          <Frame stopped={stopped} />
        </ForFiles>
      </ProjectContext>
    );
  }
  if (lost && !error) return <Alone says={NOT_RUNNING} />;
  const why = error?.message ?? stopped?.why;
  // The app begins with the last project, so there has to be a way to the others from here
  if (why !== undefined) return <Start you={you}>{why}</Start>;
  return read === undefined ? null : <Alone says={`Loading ${name}… ${Math.floor(read * 100)}%`} />;
}
