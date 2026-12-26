/** The frame around every page: which page, which tab, and what somebody should know first. */
import { openIn, usePlace } from '#page/data/address.ts';
import { useProject } from '#page/data/project.ts';
import { useNotices } from '#page/data/projects.ts';
import { SaysInMiddle } from '#page/pieces/middle.tsx';
import { BesideName } from './beside-name.tsx';
import { Header } from './header.tsx';
import { useHome } from './home.ts';
import { PageTabs } from './page-tabs.tsx';
import { Popup } from './popup.tsx';
import { TabView } from './tab-view.tsx';
import { Warnings } from './warnings.tsx';

export function Frame({ stopped }: { stopped: { why?: string } | null }) {
  const { id: project, setup, you } = useProject();
  const place = usePlace();
  const notices = useNotices();
  const { pages } = setup;
  const open = openIn(setup, place);
  const { page, tab } = open;
  const home = useHome(setup, open);
  return (
    <BesideName>
      <title>{[setup.name, page?.name].filter(Boolean).join(', ')}</title>
      <Header you={you} project={{ id: project, name: setup.name, home }} pages={pages} page={page} />
      {page && page.tabs.length > 1 ? (
        <PageTabs key={page.id} page={page} open={tab?.id} />
      ) : (
        <div className="flex-none border-b border-line" />
      )}
      <Warnings notices={[...notices, ...setup.notices]} stopped={stopped} />
      <main className="flex min-h-0 flex-1 flex-col">
        {page && tab ? (
          <TabView key={`${page.id}/${tab.id}`} page={page.id} tab={tab} />
        ) : (
          <SaysInMiddle
            says={`Page ${page?.name ?? ''} cannot be displayed because none of its tabs are available. See the warning above for details.`}
          />
        )}
      </main>
      <Popup links={place.over ?? []} />
    </BesideName>
  );
}
