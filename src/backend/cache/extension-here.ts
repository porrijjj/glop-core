/** The extension of an asset as it is on this computer, also while nobody here can use it. */
import type { ForAssets } from '#backend/files/for-assets.ts';
import { type AssetTypes, assetTypesOf } from '#backend/rules/asset-type.ts';
import { besideExtension, type ProjectTags } from '#backend/rules/tags.ts';
import { extensionOf } from '#backend/rules/whole-ids.ts';
import { type AllInstalled, type Wanted, type WantedHere, wantedOf } from './wanted.ts';

/** An extension with the tags that the project adds to it. */
export interface ExtensionHere {
  readonly extension: ForAssets;
  /** With everything that fits each. */
  readonly types: AssetTypes;
  readonly tags: ProjectTags;
  /** Why nobody can change its assets, one sentence each. */
  readonly problems: readonly string[];
  /** Set while nobody can use its extension: why nobody knows where its assets stand. Then it has a name and no rules. */
  readonly unknown?: string;
}

const whyFixed =
  ({ name }: Pick<ForAssets, 'name'>) =>
  (why: string) =>
    `Cannot change assets of ${name} until this is fixed: ${why}`;

export const withoutRules = (id: string, name: string): ForAssets => ({
  id,
  name,
  asset_types: [],
  stages: [],
  tags: [],
  validations: [],
  tools: [],
});

const NO_TYPES: AssetTypes = new Map();
const NO_TAGS: ProjectTags = { tags: [], tag_groups: [], leftOut: [] };

/** One that the project needs, with what it leaves out of the project's tags. None when it brings no asset types. */
function extensionOfWanted(
  { id, found, why }: WantedHere,
  tags: Parameters<typeof besideExtension>[1],
): { readonly here: ExtensionHere; readonly notices: readonly string[] } | undefined {
  const { forAssets, name = id, version, problems = [] } = found ?? {};
  // Without a version nobody could read it, so it can be one with asset types
  if (!forAssets && version !== undefined) return undefined;
  if (!forAssets || why !== undefined) {
    const own = withoutRules(id, name);
    const unknown = `Status is unavailable while extension ${name} cannot be loaded`;
    const { own: all } = besideExtension(own, tags);
    return {
      here: { extension: own, types: NO_TYPES, tags: all, problems: [whyFixed(own)(why ?? unknown)], unknown },
      notices: [],
    };
  }
  const { own, notices } = besideExtension(forAssets, tags);
  return {
    here: {
      extension: forAssets,
      types: assetTypesOf(forAssets),
      tags: own,
      problems: problems.map(whyFixed(forAssets)),
    },
    notices,
  };
}

/** All that a project needs, each with its address if it has one, and what somebody has to correct about it first. */
export function neededBy(
  needs: readonly Wanted[],
  installed: AllInstalled,
  tags: Parameters<typeof extensionOfWanted>[1],
) {
  const wanted = wantedOf(needs, installed);
  const all = wanted.map((one) => {
    const { here, notices = [] } = extensionOfWanted(one, tags) ?? {};
    const { found, why, ...needed } = one;
    const problems = here?.problems ?? (why === undefined ? (found?.problems ?? []) : [why]);
    return { here, notices, extension: Object.assign(needed, { name: found?.name ?? one.id, problems }) };
  });
  return {
    extensions: all.map(({ extension }) => extension),
    withAssets: new Map(all.flatMap(({ here }) => (here ? [[here.extension.id, here] as const] : []))),
    uses: new Set(wanted.flatMap(({ id, why }) => (why === undefined ? id : []))),
    without: new Map(wanted.flatMap(({ id, why }) => (why === undefined ? [] : [[id, why] as const]))),
    notices: all.flatMap(({ notices }) => notices),
  };
}

/** That of an asset whose extension the project doesn't even need, or that brings no asset types. */
function strange(id: string, unknown: string): ExtensionHere {
  return { extension: withoutRules(id, id), types: NO_TYPES, tags: NO_TAGS, problems: [unknown], unknown };
}

/** Finds the extension of an asset type, whatever an asset says there. `why` says why nobody here can use one. */
export const extensionIn =
  (all: ReadonlyMap<string, ExtensionHere>, why: (id: string) => string | undefined) => (type: string) => {
    const id = extensionOf(type);
    const without = `Extension ${id} defines no asset types. Add them to extension.json or contact its author`;
    return all.get(id) ?? strange(id, why(id) ?? without);
  };
