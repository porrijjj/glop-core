/** Short names for what the rules talk about, taken from the formats of the saved files. */
import type { Formats } from './formats.ts';

type Old = Formats['area'];
/** What an extension brings to make assets with. How a tool starts is nothing for a rule. */
export interface Extension extends Omit<Old, 'format' | 'types' | 'approval' | 'tools'> {
  readonly asset_types: readonly (Old['types'][number] & Pick<Old, 'approval'>)[];
  readonly tools: readonly Omit<Old['tools'][number], 'script'>[];
}
export type Stage = Extension['stages'][number];
export type Validation = Extension['validations'][number];
export type Tool = Extension['tools'][number];

/** Its type is a whole ID, such as `flags/banner`. */
export type Asset = Omit<Formats['asset'], 'area' | 'steps'> & { readonly steps: readonly Step[] };
type OldStep = Formats['asset']['steps'][number];
export interface Step extends OldStep {
  /** Whoever else made the same files without knowing of it. */
  readonly other_makers?: readonly Formats['who'][];
}
export type Report = NonNullable<Step['report']>;
export type Review = NonNullable<Report['review']>;
export type Result = Report['results'][number];
export type Outcome = Result['outcome'];

/** A file, or a link to another website, with what is known about it. */
export type ListedFile = Exclude<Formats['files'][number], string>;

/** What an extension or a project declares its tags with. */
export type TagGroup = NonNullable<Extension['tag_groups']>[number];
export type Tag = Formats['tags']['tags'][number];

/** A tag group with the tags in it, or those of them that can be chosen. */
export interface GroupWithTags<T extends Tag = Tag> {
  readonly group: TagGroup;
  readonly tags: readonly T[];
}

/** An asset type with everything that an asset of it can have. */
export interface AssetType {
  /** Such as `flags/banner`. */
  readonly id: string;
  /** What its extension calls it, such as `banner`. */
  readonly own: string;
  readonly name: string;
  /** The one that says all this. */
  readonly extension: { readonly id: string; readonly name: string };
  /** In the order an asset goes through them. */
  readonly stages: readonly Stage[];
  /** The IDs of the stages it can do without. */
  readonly optional: readonly string[];
  /** Every tag and tag group of its extension, also those for other types. */
  readonly tags: Extension['tags'];
  readonly tag_groups: readonly TagGroup[];
  /** The tags that fit it. */
  readonly choices: readonly GroupWithTags[];
  readonly validations: readonly Validation[];
  readonly tools: readonly Tool[];
  readonly approval: Old['approval'];
  readonly file_properties: NonNullable<Extension['file_properties']>;
  /** What the fields that its extension adds have to be. */
  readonly data: NonNullable<Extension['data']>;
}

export type Property = Formats['properties'][number];
