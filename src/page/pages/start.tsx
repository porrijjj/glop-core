/** What stands in place of a page while there is no project to show: why, and the way to one. */
import type { ReactNode } from 'react';
import type { User } from '#calls/shapes/records.ts';
import { useNotices, useOpening } from '#page/data/projects.ts';
import { Middle } from '#page/pieces/middle.tsx';
import { Says } from '#page/pieces/says.tsx';
import { Header } from './header.tsx';
import { StartButtons } from './projects.tsx';
import { Notices } from './warnings.tsx';

export const Start = ({ you, children }: { you: User; children: ReactNode }) => (
  <>
    <Header you={you} />
    <div className="flex-none border-b border-line" />
    <Notices notices={useNotices()} />
    <main className="flex min-h-0 flex-1 flex-col">
      <Middle>
        <Says>{children}</Says>
        <StartButtons opening={useOpening()} />
      </Middle>
    </main>
  </>
);
