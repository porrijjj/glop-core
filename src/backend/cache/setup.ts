/** What the shared files of a project say, in the shapes the rules take. */
import { readShared, type Shared } from '#backend/files/read.ts';
import { type ExtensionHere, extensionIn, neededBy } from './extension-here.ts';
import { type Collections, collectionsOf } from './collections.ts';
import type { Database } from './database.ts';
import { type InstalledHere, kindsFor, lacking, sectionsFor, viewsFor } from './for-page.ts';
import { Kept } from './kept.ts';
import { listProblems } from './list-problems.ts';
import { addedBy, type AddedProperties } from './record-properties.ts';
import { tagsOf, usersOf } from './shared-lists.ts';

type User = ReturnType<typeof usersOf>[number];

export type { ExtensionHere };

/** Everything of it that records are made from. */
export interface Setup {
  readonly team: readonly User[];
  /** Those who were on the team. Nobody can choose them any more. */
  readonly left: readonly User[];
  /** Where an epic or a task can stand. */
  readonly statuses: NonNullable<Shared['statuses']>['statuses'];
  /** Those that the project and its extensions add to records. */
  readonly properties: AddedProperties;
  /** Its extensions with asset types, by their ID, also while nobody can use one of them. */
  readonly withAssets: ReadonlyMap<string, ExtensionHere>;
  /** The extension of an asset type, whatever an asset says there. */
  readonly extensionOf: (type: string) => ExtensionHere;
  readonly collections: Collections;
  /**
   * The IDs of the extensions that come with glop, and of those that the project needs and that can be used here. Nothing else
   * on this computer counts in it.
   */
  readonly uses: ReadonlySet<string>;
  /** The extensions of the project that nobody here can use, by their ID, with the reason. */
  readonly without: ReadonlyMap<string, string>;
}
export interface WholeSetup extends Setup {
  readonly name: string;
  /** The extensions of the project, with the address of each that has one, and what somebody has to correct first. */
  readonly extensions: ReturnType<typeof neededBy>['extensions'];
  readonly pages: NonNullable<Shared['pages']>;
  /** Those that a tab can have, in the order it offers them. */
  readonly views: InstalledHere['views'];
  /** Those that a record can have, in the order they stand in. */
  readonly sections: InstalledHere['sections'];
  /** What somebody has to correct, one sentence each. */
  readonly notices: readonly string[];
}

/** Anyone who is or was on the team. */
export const userWith = ({ team, left }: Setup, id: string | undefined): User | undefined =>
  [...team, ...left].find((user) => user.id === id);

/** `installed` is what there is on this computer. */
export function setupOf(shared: Shared, installed: InstalledHere): WholeSetup {
  const { statuses } = shared.statuses ?? { statuses: [] };
  const { properties: own } = shared.properties ?? { properties: [] };
  const tags = tagsOf(shared.tags);
  const needs = shared.project?.extensions ?? [];
  const { notices, ...needed } = neededBy(needs, installed, tags);
  const { extensions, withAssets } = needed;
  const uses = new Set([...installed.own, ...needed.uses]);
  const all = Array.from(withAssets.values(), ({ extension }) => extension);
  const groups = [...tags.tag_groups, ...all.flatMap(({ tag_groups = [] }) => tag_groups)];
  const { notices: ofProperties, ...properties } = addedBy(own, installed, { uses, without: needed.without, groups });
  const sections = sectionsFor(installed, uses);
  return {
    name: shared.project?.name ?? '',
    ...needed,
    uses,
    team: usersOf(shared.users, true),
    left: usersOf(shared.users, false),
    statuses,
    properties,
    extensionOf: extensionIn(withAssets, properties.whyWithout),
    collections: collectionsOf({
      statuses,
      properties: properties.all,
      ...tags,
      extensions: all,
    }),
    pages: shared.pages ?? { pages: [] },
    views: viewsFor(installed, uses),
    sections,
    notices: [
      ...listProblems({ statuses, properties: own }, { ofProperties, ofTags: notices }),
      ...extensions.flatMap(({ problems }) => problems),
      ...lacking('section', sections),
      ...lacking('property kind', kindsFor(installed, uses)),
    ],
  };
}

/** The same from what the cache has of the shared files. */
export const setupIn = (db: Database, installed: InstalledHere): WholeSetup =>
  setupOf(readShared(Kept.shared(db)).value, installed);
