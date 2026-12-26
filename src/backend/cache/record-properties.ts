/** The properties that a project and its extensions add to epics, tasks and assets, as one list. */
import type { Drawing } from '#backend/files/drawn.ts';
import { entriesFor } from '#backend/files/entries.ts';
import { type BroughtProperty, kindOfGlop, type OwnProperty, type PropertyKind } from '#backend/files/property.ts';
import type { RecordProperty } from '#backend/rules/properties.ts';
import { isTakenBy } from '#backend/rules/tags.ts';
import { extensionOf, ownId } from '#backend/rules/whole-ids.ts';
import { type InstalledHere, kindsFor } from './for-page.ts';
import { notNeeded } from './wanted.ts';

export interface Added extends RecordProperty {
  /** The property it stands right after or before. */
  readonly after?: string;
  readonly before?: string;
  /** What draws its values, when an extension does. */
  readonly drawing?: Drawing;
}

/** What the project has of its extensions. */
interface Here {
  /** Those that can be used, by their ID. */
  readonly uses: ReadonlySet<string>;
  /** Why nobody here can use the others that it needs. */
  readonly without: ReadonlyMap<string, string>;
}

export interface AddedProperties {
  readonly all: readonly Added[];
  /** Why nobody here can use an extension that a value names. None for one that is here. */
  readonly whyWithout: (extension: string) => string | undefined;
  /** Whether nothing else says that this extension is missing, since the project doesn't need it. */
  readonly isStrange: (extension: string) => boolean;
}

type Said = Pick<BroughtProperty | OwnProperty, 'id' | 'name' | 'types'>;
type Kind = Pick<Added, 'kind' | 'drawing' | 'fixed'>;

/** Without the extension of its kind, a value stays as it is and is shown as text. */
function kindOf({ kind, name }: { kind: string; name: string }, kinds: readonly PropertyKind[], why: Why) {
  const own = kindOfGlop(kind);
  if (own) return { is: { kind: own } satisfies Kind };
  const found = kinds.find(({ id }) => id === kind);
  if (found) return { is: { kind: found.as, drawing: found } satisfies Kind };
  const extension = extensionOf(kind);
  const wrong = why(extension) ?? `Extension ${extension} has no property kind ${ownId(kind)}`;
  return { is: { kind: 'text', fixed: wrong } satisfies Kind, notice: `Property ${name}: ${wrong}`, extension };
}
type Why = AddedProperties['whyWithout'];

/** Its own come first, and those of extensions by their ID. The notices are about `properties.json`. */
export function addedBy(
  own: readonly OwnProperty[],
  installed: InstalledHere,
  { uses, without, groups }: Here & { readonly groups: Parameters<typeof isTakenBy>[0] },
): AddedProperties & { readonly notices: readonly string[] } {
  const isStrange = (extension: string) => !uses.has(extension) && !without.has(extension);
  const whyWithout = (extension: string) =>
    uses.has(extension) ? undefined : (without.get(extension) ?? notNeeded(extension, installed));
  const kinds = kindsFor(installed, uses);
  const isTaken = isTakenBy(groups);
  const notices: string[] = [];
  const added = (one: OwnProperty | BroughtProperty, isOwn: boolean): Added => {
    const { is, notice, extension = '' } = kindOf(one, kinds, whyWithout);
    // Of an extension that the project needs, something else says already that it is missing
    if (isOwn && notice !== undefined && !without.has(extension)) notices.push(notice);
    return { ...one, ...is };
  };
  /** A tag group of assets keeps its word, so that never means two things. */
  const withoutTaken = <Of extends Said>(one: Of): Of => {
    if (!one.types.includes('asset') || !isTaken(one)) return one;
    notices.push(`Property ${one.name}: conflicts with an asset tag group ID or name. Use a different ID and name`);
    return { ...one, types: one.types.filter((type) => type !== 'asset') };
  };
  return {
    all: [
      ...own.map((one) => added(withoutTaken(one), true)),
      ...entriesFor(installed.properties, uses).map((one) => added(one, false)),
    ],
    whyWithout,
    isStrange,
    notices,
  };
}
