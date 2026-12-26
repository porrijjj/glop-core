import { entriesFor } from '#backend/files/entries.ts';
import type { FileType } from '#backend/files/file-type.ts';
import type { Brought } from '#backend/files/for-page.ts';
import type { Look, Mark } from '#backend/files/look.ts';
import type { Contents } from './contents.ts';
import type { Media } from './media.ts';
import type { Setup } from './setup.ts';
import type { Texts } from './texts.ts';
import type { AllInstalled } from './wanted.ts';

/** What there is on this computer. A project only has what it uses. */
export interface Installed extends Brought, AllInstalled {}
/** Somebody can install something while a project is open. */
export type Finds = () => Installed;

/** What somebody saw of the files while this program did something else. */
export interface Seen extends Look {
  /** The real size and date of every event, from somebody who wants to know whether one changed. */
  readonly events?: ReadonlyMap<string, Mark>;
  /** The version there was before. */
  readonly since: string;
  /** The large files somebody has read by now. */
  readonly contents?: Contents;
}

/** What everything in the cache is made from. */
export interface From {
  readonly texts: Texts;
  readonly media: Media;
  /** The types of files that the project has. */
  readonly types: readonly FileType[];
  readonly setup: Setup;
}

/** The types of files of a project. */
export const typesFor = ({ types }: Installed, { uses }: Setup): readonly FileType[] => entriesFor(types, uses);
