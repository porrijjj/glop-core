/** The extensions on this computer, for every project on it. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { EXTENSION, extensionIn, type InstalledExtension, nothingIn } from '#backend/files/extension.ts';
import { ListAtHome } from '#backend/files/list-at-home.ts';
import { word } from '#backend/files/pieces.ts';
import { MADE } from '#backend/files/places.ts';
import { whyNot } from '#backend/files/saving.ts';
import { NotSaved } from '#backend/files/write.ts';

/**
 * One that somebody works on is used from their own folder, so what they change there counts at once. Any other says where it
 * is from, and its folder is glop's own.
 */
const known = z.strictObject({
  id: word,
  folder: z.string().min(1),
  from: z.string().min(1).exactOptional(),
  /** What its tools were prepared with. None while they were not. */
  prepared: z.string().exactOptional(),
});
export type Known = z.infer<typeof known>;
export const list = new ListAtHome('extensions.json', 'extensions', 1, known);

/** Where glop puts extensions. Each has a folder, and each of its versions one of its own in there. */
export const allIn = (home: string): string => join(home, MADE, 'extensions');
export const homeOf = (home: string, id: string): string => join(allIn(home), id);

const isGone = (error: unknown) =>
  error instanceof Error && 'code' in error && ['ENOENT', 'ENOTDIR'].includes(String(error.code));

/** What the file in a folder says. None when there is no such file. One that nobody can open is refused in words. */
export function contentIn(folder: string): string | undefined {
  const file = join(folder, EXTENSION);
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    if (isGone(error)) return undefined;
    throw new NotSaved(whyNot(file, error), { cause: error });
  }
}

/** What it says right now, or why nobody can tell. One that can't be read must not hide the others. */
function lookAt(id: string, folder: string): string | InstalledExtension {
  const gone = `Extension ${id} is no longer in ${folder}. Install it again`;
  try {
    return contentIn(folder) ?? { ...nothingIn(id, folder), why: gone };
  } catch (error) {
    if (!(error instanceof NotSaved)) throw error;
    return { ...nothingIn(id, folder), why: `Could not read extension ${id}: ${error.message}` };
  }
}

/** Gives what each of them says right now. It reads a file again only when that says something else than before. */
export function reading(): (all: readonly Known[]) => readonly InstalledExtension[] {
  const read = new Map<string, { readonly content: string; readonly extension: InstalledExtension }>();
  return (all) =>
    all.map(({ id, folder }) => {
      const content = lookAt(id, folder);
      if (typeof content !== 'string') return content;
      const before = read.get(id);
      if (before?.content === content && before.extension.folder === folder) return before.extension;
      const extension = extensionIn(id, folder, content);
      read.set(id, { content, extension });
      return extension;
    });
}

/** The same for whoever can go on without them. `why` is set when nobody can read which ones there are. */
export function triedExtensions(
  home: string,
  read = reading(),
): { readonly extensions: readonly InstalledExtension[]; readonly why?: string } {
  const { saved, ...rest } = list.tried(home);
  return { extensions: read(saved), ...rest };
}

/** Gives what is installed right now. */
export function findExtensions(home: string): () => readonly InstalledExtension[] {
  const read = reading();
  return () => read(list.read(home));
}

/** Where each one is from, which is its folder when somebody works on it there. */
export const placesOn = (home: string): ReadonlyMap<string, string> =>
  new Map(list.read(home).map(({ id, folder, from = folder }) => [id, from]));
