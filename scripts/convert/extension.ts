/** What an area said until now, as an extension says it. */
import { posix } from 'node:path';
import { parsed } from '#backend/files/json.ts';
import { VERSION } from '#backend/files/version.ts';
import type { Formats } from '#backend/rules/formats.ts';
import { programs } from './programs.ts';

const folderOf = (script: string) => (script.includes('/') ? `./${posix.dirname(script)}` : './');

const run = (script: string) => ['uv', 'run', '--project', folderOf(script), '--frozen', '--no-sync', `./${script}`];

/** What the extension says. Whoever could approve in an area can for each of its asset types. Every tool was a Python script, beside a list of the packages it needs. */
export function extensionFrom(text: string, about?: string): object {
  const { format: _, id, name, types, approval, tools, ...lists } = parsed(text) as Formats['area'];
  const folders = [...new Set(tools.map(({ script }) => folderOf(script)))];
  return {
    id,
    name,
    version: '0.0.0',
    about: about ?? `Make, change or review what belongs to ${name}.`,
    needs: [{ id: 'glop', version: VERSION }],
    asset_types: types.map((type) => Object.assign({}, type, { approval })),
    ...lists,
    tools: tools.map(({ script, ...tool }) => ({ ...tool, run: run(script) })),
    ...(tools.length > 0 && {
      prepare: folders.map((folder) => ({
        run: ['uv', 'sync', '--project', folder, '--locked'],
        lock: posix.join(folder, 'uv.lock'),
      })),
      programs,
    }),
  };
}
