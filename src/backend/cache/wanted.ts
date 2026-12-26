/** Which extensions a project needs, and whether they are here. */
import type { InstalledExtension } from '#backend/files/extension.ts';
import type { Project } from '#backend/files/formats.ts';
import { isOlder } from '#backend/files/version.ts';

export type { InstalledExtension };
export type Wanted = Project['extensions'][number];

export interface AllInstalled {
  /** Those that come with glop too, which a project can also list. */
  readonly extensions: readonly InstalledExtension[];
  /** Why nobody can tell what somebody installed. Then only those that come with glop are here, and everything else works. */
  readonly whyUnknown?: string;
}

/** What to type. Only an address that belongs to the project is the same for everybody. */
const howToGet = (id: string, from: string | undefined) =>
  from === undefined
    ? 'No download URL is recorded in this project. Ask for its folder or URL and run glop install with it'
    : `Run glop install ${id} in this project to get it from ${from}`;

const notInstalled = (id: string, from?: string) => `Extension ${id} is not installed. ${howToGet(id, from)}`;

/** Why nobody here can use an extension of the project. None for one that is fine. */
function whyNot(
  { id, version, from }: Wanted,
  found: InstalledExtension | undefined,
  whyUnknown: string | undefined,
): string | undefined {
  if (!found) return whyUnknown ?? notInstalled(id, from);
  const { name, why, version: own } = found;
  if (why !== undefined || own === undefined) return why;
  return isOlder(own, version)
    ? `${name} ${own} is older than required (${version}). ${howToGet(id, from)}`
    : undefined;
}

/** Why nobody can use an extension that something names while the project doesn't need it. */
export const notNeeded = (id: string, { extensions, whyUnknown }: AllInstalled): string =>
  extensions.some((one) => one.id === id)
    ? `This project does not use extension ${id}. Run glop install ${id} to add it`
    : (whyUnknown ?? notInstalled(id));

/** An extension that the project needs. `why` says why nobody here can use it. */
export interface WantedHere extends Wanted {
  readonly found: InstalledExtension | undefined;
  readonly why: string | undefined;
}

/** In the order of the project, so that it is the same on every computer. */
export const wantedOf = (all: readonly Wanted[], { extensions, whyUnknown }: AllInstalled): WantedHere[] =>
  all.map((one) => {
    const found = extensions.find(({ id }) => id === one.id);
    return { ...one, found, why: whyNot(one, found, whyUnknown) };
  });
