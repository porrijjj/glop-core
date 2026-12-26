/** The guides that agents read: one about glop itself, and one that each extension can bring. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type InstalledExtension, OWN_GUIDES } from '#backend/files/extension.ts';
import { hasFile } from '#backend/files/file-at.ts';
import { NotSaved } from '#backend/files/write.ts';

function guideIn(folder: string, place: string): string {
  if (!hasFile(folder, place)) throw new NotSaved(`Guide ${place} not found in ${folder}`);
  return readFileSync(join(folder, place), 'utf8').trim();
}

/** What to type for a guide. */
export const typedFor = (id?: string): string => ['glop guide', ...(id === undefined ? [] : [id])].join(' ');

/** Those that somebody can read right now. */
export const withGuide = (all: readonly InstalledExtension[]): readonly InstalledExtension[] =>
  all.filter(({ guide }) => guide !== undefined);

/** One that glop brings, which are all in `folder`. None when nothing of glop is called like that. */
export const ownGuide = (folder: string, name: string): string | undefined =>
  OWN_GUIDES.includes(name) ? guideIn(folder, `${name}.md`) : undefined;

/** What to read first. It names the guides of the extensions, or `why` nobody can tell which there are. */
export function firstGuide(folder: string, all: readonly InstalledExtension[], why?: string): string {
  const named = withGuide(all).map(({ id, about = '' }) => `- \`${typedFor(id)}\`: ${about}`);
  const others = why === undefined ? named : [why];
  return [guideIn(folder, 'start.md'), ...(others.length > 0 ? [['Extension guides', ...others].join('\n')] : [])].join(
    '\n\n',
  );
}

export function guideOf({ id, name, folder, guide, why }: InstalledExtension): string {
  if (why !== undefined) throw new NotSaved(why);
  if (guide === undefined) throw new NotSaved(`${name} (${id}) has no guide`);
  return `${guideIn(folder, guide)}\n\nReferenced files are in ${dirname(join(folder, guide))}`;
}
