/** What a made-up project is about, for tests. */
import { extensionIn, type InstalledExtension, type SavedExtension } from '#backend/files/extension.ts';
import type { Statuses } from '#backend/files/formats.ts';
import { EDITION } from '#backend/files/edition.ts';
import { VERSION } from '#backend/files/version.ts';
import { SECTIONS } from '#backend/files/section.ts';
import { VIEWS } from '#backend/files/view.ts';
import type { Installed } from './from.ts';
import { setupOf } from './setup.ts';

/** What the extension that brings its asset types says. */
export const EXTENSION = {
  format: 1,
  id: 'cakes',
  name: 'Cakes',
  version: '1.2.0',
  about: 'Bake cakes.',
  needs: [{ id: 'glop', version: VERSION }],
  stages: ['bake', 'pack'].map((id) => ({
    id,
    name: id,
    goal: 'Do it.',
    done: 'It is done.',
    holds: 'several',
    links: id === 'pack',
  })),
  asset_types: [
    {
      id: 'cake',
      name: 'Cake',
      about: 'Round.',
      stages: ['bake', 'pack'],
      optional: ['pack'],
      approval: { by: ['person'], open_results: 'block' },
    },
  ],
  tags: [{ id: 'small', name: 'Small', about: 'For one.', types: ['cake'] }],
  tools: [
    {
      id: 'mixer',
      name: 'Mixer',
      use: 'Mix the dough.',
      run: ['./mixer.py'],
      args: 'IN OUT',
      types: ['cake'],
      stages: ['bake'],
    },
  ],
  validations: [
    {
      id: 'taste',
      name: 'Taste',
      proves: 'It tastes right.',
      types: ['cake'],
      stages: ['bake'],
      on: ['part'],
      required: true,
      evidence: false,
    },
  ],
} satisfies SavedExtension & { readonly format: number };
/** That extension on somebody's computer. `other` is what it says besides or instead. */
export const installed = (other: object = {}): InstalledExtension =>
  extensionIn(EXTENSION.id, '/made-up/cakes', JSON.stringify({ ...EXTENSION, ...other }));

const all: Installed = {
  extensions: [installed()],
  own: [],
  types: [
    {
      id: 'cakes/recipe',
      name: 'Recipe',
      icon: 'text',
      endings: { '.txt': { media_type: 'text/plain; charset=utf-8' } },
      cover: true,
      extension: EXTENSION.id,
      version: '1',
      drawing: '',
      missing: [],
      folder: () => '/made-up/cakes',
      code: () => ({ measure: ({ size }) => ({ seconds: size }) }),
    },
  ],
  views: VIEWS,
  sections: SECTIONS,
  properties: [],
  propertyKinds: [],
};

/** With a type of files that takes a second to read a byte. */
export const INSTALLED = (): Installed => all;

export const STATUSES = ['to-do', 'doing', 'done'];
/** `doing` is the name of the second one. */
export const statusesWith = (doing: string): Statuses => ({
  statuses: [
    { id: 'to-do', name: 'To do', category: 'to-do' },
    { id: 'doing', name: doing, category: 'in-progress' },
    { id: 'done', name: 'Done', category: 'done' },
  ],
});

const nothing = { project: undefined, properties: undefined, pages: undefined, users: new Map(), tags: new Map() };
export const SETUP = setupOf(
  {
    ...nothing,
    project: { edition: EDITION, name: 'Bakery', extensions: [{ id: EXTENSION.id, version: '0.0.0' }] },
    statuses: statusesWith('Doing'),
  },
  all,
);
/** What its lists can hold. */
export const { collections } = SETUP;
