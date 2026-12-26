/** An extension is there once for all projects of this computer, so another one can't just take its place. */
import type { InstalledExtension } from '#backend/files/extension.ts';
import { isOlder } from '#backend/files/version.ts';
import { NotSaved } from '#backend/files/write.ts';
import { ownersOf, takenFrom } from './endings.ts';
import { findExtensions, type Known, list } from './installed.ts';
import { projectsWith } from './needing.ts';

/** The same for every version from there. Only a repo on GitHub has its version behind `/tree/`. */
const sourceIn = (from: string) =>
  from.startsWith('https://github.com/')
    ? from.replace(/(?:\/tree\/|#sha256=).*$/u, '').toLowerCase()
    : from.replace(/#sha256=[0-9a-f]{64}$/u, '');

const isFrom = (place: string, { from, folder }: Known) =>
  from === undefined ? place === folder : sourceIn(place) === sourceIn(from);

/** Those that come with glop are always there, as they are. */
export function refuseOwn(own: readonly InstalledExtension[], id: string | undefined): void {
  const found = own.find((one) => one.id === id);
  if (found) throw new NotSaved(`${found.name} (${found.id}) is built into glop and cannot be replaced or uninstalled`);
}

/**
 * Refuses one that wants what another has, so that nobody wonders which of them shows a file. What it has already, no other
 * has, so a new version of it keeps that.
 */
export function refuseTaken(home: string, own: readonly InstalledExtension[], extension: InstalledExtension): void {
  const taken = takenFrom(extension, ownersOf([...own, ...findExtensions(home)()]));
  if (taken.length === 0) return;
  const inWay = [...new Set(taken.map(({ by }) => by))].filter((by) => !own.includes(by));
  throw new NotSaved(
    [
      `${extension.name} ${extension.version ?? ''} cannot be installed alongside your current extensions`,
      ...taken.map(({ by, ending }) => `${by.name} (${by.id}) already handles ${ending}`),
      ...inWay.map(({ id, name }) => `To uninstall ${name} from this computer, run glop uninstall ${id}`),
    ].join('\n'),
  );
}

/** What to type to get one in any case, however it is called there. */
export const replacing = (said: string): string => `glop install ${/\s/u.test(said) ? `"${said}"` : said} --replace`;

export interface Next {
  readonly extension: InstalledExtension;
  /** Its address, or the folder it is used from. */
  readonly place: string;
}

/** Refuses one from somewhere else, and an older one. `project` is the one that somebody is in, and `command` goes on anyway. */
export function refuseAnother(
  home: string,
  { extension, place }: Next,
  { project, command }: { readonly project: string | undefined; readonly command: string },
): void {
  const { id, name, version = '' } = extension;
  const known = list.read(home).find((one) => one.id === id);
  const now = findExtensions(home)().find((one) => one.id === id);
  if (!known || !now) return;
  const isBack = known.from !== undefined && now.version !== undefined && isOlder(version, now.version);
  if (isFrom(place, known) && !isBack) return;
  const users = projectsWith(home, id, project);
  throw new NotSaved(
    [
      `${now.name} ${now.version ?? `(${id})`} is already installed from ${known.from ?? known.folder}; ${place} provides ${name} ${version}${isBack ? ' (older)' : ''}`,
      `All projects on this computer share one copy of ${id}${users.length === 0 ? '' : ` (used by: ${users.join(', ')})`}`,
      `To replace it for all projects, run ${command}`,
    ].join('\n'),
  );
}
