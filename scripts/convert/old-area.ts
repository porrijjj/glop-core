/** Makes the `extension.json` of an area out of its `area.json`, which stays as it is. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { format } from 'oxfmt';
import { parse } from 'yaml';
import STYLE from '#.oxfmtrc.json' with { type: 'json' };
import type { ForAssets } from '#backend/files/for-assets.ts';
import { EXTENSION, extensionFormat, extensionIn, type InstalledExtension } from '#backend/files/extension.ts';
import type { Formats } from '#backend/rules/formats.ts';
import { json, jsonIf, textOf, Wrong } from './old-files.ts';
import { extensionFrom } from './extension.ts';

/** What every area had that arranged no page of its own. */
const USUAL = 'shapes';

function iconOf(file: string): string {
  const said = json(file) as { readonly id?: unknown } | null | undefined;
  const layout = jsonIf(join(dirname(file), 'dashboard/layout.json')) as Formats['layout'] | undefined;
  const own = (layout?.pages ?? []).filter((page) => typeof page !== 'string');
  return (own.find((page) => page.id === said?.id) ?? own[0])?.icon ?? USUAL;
}

/** When to use it, which its SKILL.md says at the top. */
function aboutIn(file: string): string | undefined {
  const skill = join(dirname(file), 'SKILL.md');
  const [, header = ''] = existsSync(skill) ? readFileSync(skill, 'utf8').split(/^---\r?$/mu) : [];
  const said = parse(header) as { readonly description?: unknown } | null;
  return typeof said?.description === 'string' ? said.description.trim() : undefined;
}

function read(file: string): InstalledExtension & { readonly text: string } {
  if (!existsSync(file) || basename(file) !== 'area.json') throw new Wrong(`${file} is not the area.json of an area`);
  const text = JSON.stringify({ format: extensionFormat.number, ...extensionFrom(textOf(file), aboutIn(file)) });
  const { id } = json(file) as { readonly id: string };
  return { ...extensionIn(id, dirname(file), text), text };
}

export interface Area {
  /** What it says from now on. */
  readonly extension: ForAssets;
  /** The icon of its page until now. */
  readonly icon: string;
}

/** One with nothing to correct. */
function rightAt(file: string): Area & { readonly text: string } {
  const { forAssets, why, problems, text } = read(file);
  if (!forAssets || problems.length > 0) throw new Wrong(`${file}: ${[why ?? '', ...problems].join('\n').trim()}`);
  return { extension: forAssets, icon: iconOf(file), text };
}
export function rightArea(file: string): Area {
  const { extension, icon } = rightAt(file);
  return { extension, icon };
}

/** What somebody wrote into the new file since stays. */
export async function convertArea(file: string): Promise<void> {
  const made = join(dirname(file), EXTENSION);
  if (existsSync(made)) throw new Wrong(`There is ${made} already, so delete it to make it again`);
  const { code } = await format(made, rightAt(file).text, STYLE);
  writeFileSync(made, code);
}
