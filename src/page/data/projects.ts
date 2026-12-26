/** The projects on this computer, and how somebody goes to another one or makes one. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { App } from '#calls/app.ts';
import type { ProjectId } from '#calls/shapes/ids.ts';
import { addressOf } from './address.ts';
import { useConnection, whyNot } from './connection.ts';

const useAll = () => useQuery(useConnection().ask.projects.queryOptions({})).data;

/** None while glop hasn't said it. */
export const useProjects = () => useAll()?.projects ?? [];

const NONE: readonly string[] = [];
/** What is wrong on this computer, whatever the project. */
export const useNotices = () => useAll()?.notices ?? NONE;

type Chosen = NonNullable<Awaited<ReturnType<App['chooseFolder']>>>;

/** What came of the last try, when it didn't lead to a project. */
interface Left {
  failed?: string;
  /** The folder has no project yet, but one can be made there. */
  empty?: Chosen;
}

const go = (project: ProjectId) => location.assign(addressOf(project));

/** glop remembers the last one that was opened, and starts with it the next time. */
export function useOpening() {
  const { ask } = useConnection();
  const { mutateAsync: open } = useMutation(ask.open.mutationOptions());
  const { mutateAsync: init } = useMutation(ask.init.mutationOptions());
  const [left, setLeft] = useState<Left>({});
  const attempt = async (work: () => Promise<Left | null>) => {
    setLeft({});
    try {
      setLeft((await work()) ?? {});
    } catch (error) {
      setLeft({ failed: error instanceof Error ? whyNot(error) : String(error) });
    }
  };

  const openOne = async (chosen: Chosen): Promise<Left | null> => {
    const { project } = await open({ project: chosen.id });
    if (project === null) return { empty: chosen };
    go(project);
    return null;
  };
  const makeOne = async ({ id }: Chosen) => {
    const { project } = await init({ project: id });
    go(project);
    return null;
  };
  /** Only the app can show the folders of this computer. */
  const { glop: app } = window;
  const inFolder = (work: typeof openOne) => () =>
    attempt(async () => {
      const chosen = await app?.chooseFolder();
      return chosen ? work(chosen) : null;
    });
  return {
    ...left,
    pick: (project: ProjectId) =>
      attempt(async () => {
        await open({ project });
        go(project);
        return null;
      }),
    make: (chosen: Chosen) => attempt(() => makeOne(chosen)),
    choose: app && { toMake: inFolder(makeOne), toOpen: inFolder(openOne) },
  };
}
