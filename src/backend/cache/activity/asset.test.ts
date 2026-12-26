/** What the activity of an asset says happened. */
import { expect, test } from 'vitest';
import { EXTENSION, SETUP } from '#backend/cache/sample-extension.ts';
import { currentAsset } from '#backend/files/current.ts';
import type { AssetEvent } from '#backend/files/events.ts';
import type { SavedAsset } from '#backend/files/read.ts';
import { assetEvents } from './asset.ts';

const part = (name: string) => ({ name, parent: null, steps: [{ stage: 'bake' }], deleted: false });
const text = {
  type: 'cakes/cake',
  name: 'Layer cake',
  about: null,
  epics: [],
  tags: [],
  project_tags: [],
  properties: {},
};

/** What it says after these events. */
function saidAfter(...events: readonly AssetEvent[]) {
  const saved: SavedAsset = {
    kind: 'assets',
    id: 'layer-cake',
    place: 'layer-cake',
    text: { ...text, steps: [{ stage: 'bake' }], data: null, fork: null },
    parts: new Map([
      ['base', part('Base')],
      ['top', part('Top')],
    ]),
    folder: undefined,
    events: events.map((event, n) => Object.assign({ id: String(n), at: new Date(n), order: new Date(n) }, event)),
  };
  const here = SETUP.withAssets.get(EXTENSION.id);
  return here && assetEvents(saved, currentAsset(here.types.get('cake'), saved, SETUP.team), here, SETUP);
}
const handIn = (step: string, letter: string, ...sources: readonly string[]): AssetEvent => ({
  what: 'handed in',
  who: { name: 'Ann' },
  step,
  files: [
    {
      path: `${step}-${letter}.txt`,
      sha256: letter.repeat(64),
      ...(sources.length > 0 && { sources: sources.map((path) => ({ path })) }),
    },
  ],
});

test('a mistake in one step never hides what happened to the others', () => {
  const notThereYet = 'top.bake-b.txt';
  expect(
    saidAfter(
      { what: 'created' },
      handIn('base.bake', 'a', notThereYet),
      handIn('top.bake', 'a'),
      handIn('bake', 'a'),
      handIn('top.bake', 'b'),
    ),
  ).toMatchObject([
    { name: 'Asset added' },
    { name: 'Base, bake: in review', row: { workflow: 'in review' } },
    { name: 'Top, bake: in review', row: { workflow: 'in review' } },
    { name: 'bake: waiting', row: { workflow: 'waiting' } },
    { name: 'Top, bake: files updated', row: { workflow: 'in review' } },
  ]);
});
