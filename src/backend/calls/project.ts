import { definitions } from '#backend/rules/definitions.ts';
import type { project as definition } from '#calls/project.ts';
import type { Answers } from './does.ts';
import { teamAndYou } from './people.ts';
import { drawnBy } from './shown/drawn.ts';
import { fileTypeOf } from './shown/file-type.ts';
import { propertyOf } from './shown/property.ts';
import { sectionsIn } from './shown/section.ts';
import { tabOf } from './shown/tab.ts';
import { typesOf } from './shown/types.ts';

/** `home` is the folder of whoever uses this computer. */
export const projectFor =
  (home: string): Answers<typeof definition> =>
  (now) => {
    const { all, notices, setup, types, version } = now;
    const { users, you, whyNoYou } = teamAndYou(setup.team, home);
    return {
      version,
      name: setup.name,
      users,
      you,
      pages: all.pages.map(({ id, name, icon, tabs }) =>
        Object.assign({ id, name, tabs: tabs.map((tab) => tabOf(tab, all)) }, icon !== undefined && { icon }),
      ),
      opens: all.opens,
      sections: sectionsIn(all),
      types: typesOf(all),
      properties: setup.collections.properties.map((one) => propertyOf(one, now)),
      workflow: definitions.workflow.map(({ id, name, tone, weak }) =>
        Object.assign({ id, name, tone }, weak && { weak }),
      ),
      views: setup.views.map((view) => {
        const { id, name, icon, lines, opens } = view;
        return { id, name, icon, lines, ...(opens && { opens }), ...drawnBy(view) };
      }),
      fileTypes: types.map((type) => fileTypeOf(type, now.wrongTypes)),
      notices: [...(whyNoYou === undefined ? [] : [whyNoYou]), ...notices],
      shut: [...now.shutNotices],
      extensions: setup.extensions.map(({ id, name, problems }) => ({ id, name, problems: [...problems] })),
    };
  };
