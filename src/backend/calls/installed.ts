/** What adds to glop on this computer, once it is installed. */
import { firstGuide, guideOf, ownGuide } from '#backend/extensions/guides.ts';
import { extensionsIn, finding } from '#backend/extensions/file-types.ts';
import { findExtensions, placesOn, triedExtensions } from '#backend/extensions/installed.ts';
import { uninstall } from '#backend/extensions/installing.ts';
import { refuseOwn } from '#backend/extensions/replacing.ts';
import { runTool } from '#backend/extensions/running.ts';
import { takeSkill, writeSkills } from '#backend/extensions/skills.ts';
import type { InstalledExtension } from '#backend/files/extension.ts';
import { Refused } from './refusal.ts';

export { extensionsIn, findExtensions, finding, placesOn, runTool, takeSkill, writeSkills };

/** An extension on this computer by its ID. */
function calledOn(home: string, id: string): InstalledExtension {
  const all = findExtensions(home)();
  const extension = all.find((one) => one.id === id);
  if (extension) return extension;
  const names = all.map((one) => one.id).join(', ');
  throw new Refused(`Extension ${id} is not installed${names === '' ? '' : `. Installed: ${names}`}`);
}

/** What an agent has to read. Without a name it is where to start, and the guides of glop itself are in `folder`. */
export function guide(home: string, folder: string, name: string | undefined): string {
  if (name !== undefined) return ownGuide(folder, name) ?? guideOf(calledOn(home, name));
  const { extensions, why } = triedExtensions(home);
  return firstGuide(folder, extensions, why);
}

/** The projects that need it go on needing it, since it is still installed on the computers of others. */
export function remove(home: string, own: readonly InstalledExtension[], id: string) {
  refuseOwn(own, id);
  const extension = calledOn(home, id);
  return { extension, kept: uninstall(home, id)?.kept };
}
