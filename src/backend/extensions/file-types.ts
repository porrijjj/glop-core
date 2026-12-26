/** Finds what extensions bring to glop, its types of files, views, sections and properties: those that come with it, and those that somebody installed. */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { inOrder } from '#backend/files/entries.ts';
import { type InstalledExtension, extensionIn } from '#backend/files/extension.ts';
import { wrongWith } from '#backend/files/file-type.ts';
import { broughtBy, typesIn } from './brought.ts';
import { ownersOf, sayTaken, takenFrom } from './endings.ts';
import { contentIn, findExtensions, reading, triedExtensions } from './installed.ts';
import { missingIn } from './missing.ts';

/** The extensions that come with glop, each in a folder with its ID. They are read like any other. */
export const extensionsIn = (folder: string): readonly InstalledExtension[] =>
  (existsSync(folder) ? readdirSync(folder) : []).flatMap((id) => {
    const content = contentIn(join(folder, id));
    return content === undefined ? [] : [extensionIn(id, join(folder, id), content)];
  });

/** Gives what there is right now on this computer, of which each project only has what it uses. `own` are the extensions that come with glop. */
export function finding(home: string, own: readonly InstalledExtension[]) {
  const read = reading();
  return () => {
    const { extensions: installed, why } = triedExtensions(home, read);
    const extensions = inOrder(own, installed);
    return { extensions, ...broughtBy(extensions, own), ...(why !== undefined && { whyUnknown: why }) };
  };
}

/** What is wrong with the files of each extension, by its ID and one sentence each. This runs the code of their file types. */
export function wrongFiles(home: string, own: readonly InstalledExtension[]): ReadonlyMap<string, readonly string[]> {
  const all = inOrder(own, findExtensions(home)());
  const owners = ownersOf(all);
  return new Map(
    all.map((extension) => {
      const types = typesIn(extension, own.includes(extension)).flatMap(wrongWith);
      const taken = takenFrom(extension, owners).map(sayTaken);
      return [extension.id, [...new Set([...missingIn(home, extension), ...types, ...taken])]];
    }),
  );
}
