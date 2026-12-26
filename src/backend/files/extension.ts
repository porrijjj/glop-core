/**
 * What an extension says about itself in the `extension.json` at the top of its folder. People write it by hand, so unlike
 * the files of a project it leaves out what isn't there. Every path in it starts at that folder.
 */
import { z } from 'zod';
import { address } from '#calls/shapes/address.ts';
import { extensionProblems, rowProblems } from '#backend/rules/extension.ts';
import { broughtForAssets, forAssets, type ForAssets } from './for-assets.ts';
import { broughtForPage, type ForPage, forPage, NOTHING_FOR_PAGE, pageProblems } from './for-page.ts';
import { parsed, saved, Unreadable, withoutNumber } from './json.ts';
import { hash, path, text, version, word } from './pieces.ts';
import { Problems } from './problems.ts';
import { command, OWN_FILE } from './run.ts';
import { isOlder, VERSION } from './version.ts';

export const EXTENSION = 'extension.json';
/** It rises when an `extension.json` that somebody wrote already would stop being valid or mean something else. `needs` says the rest. */
const FORMAT = 1;
const GLOP = 'glop';
/** The guides that glop brings, which people read by these names. */
export const OWN_GUIDES: readonly string[] = ['start', 'making', 'reviewing', 'extending'];

/** A program that glop gets when a tool needs it. `file` is the one to start in the ZIP at that address. */
const packed = z.strictObject({ get: address, sha256: hash, file: path }).exactOptional();
const program = z.strictObject({
  version,
  'windows-x64': packed,
  'windows-arm64': packed,
  'mac-x64': packed,
  'mac-arm64': packed,
  'linux-x64': packed,
  'linux-arm64': packed,
});

const ONLY_GLOP = 'needs can only list glop; extension dependencies are not supported yet';

const about = {
  id: word.refine((id) => id !== GLOP && !OWN_GUIDES.includes(id), 'reserved by glop; choose another ID'),
  name: text,
  version,
  /** When to use it, for an agent that looks for something to help. */
  about: text.max(1000, 'use at most 1000 characters'),
  /** The oldest version of glop that knows all it says. */
  needs: z.tuple([z.strictObject({ id: z.literal(GLOP, ONLY_GLOP), version })], {
    error: ({ code }) => (code === 'too_big' ? ONLY_GLOP : undefined),
  }),
};
const extension = z
  .strictObject({
    ...about,
    /** What to read first. It can lead to others beside it. */
    guide: path.exactOptional(),
    ...forAssets,
    ...forPage,
    /** What has to run once, in its folder, before its tools can, and again when the file changes that says what it gets. */
    prepare: z.array(z.strictObject({ run: command, lock: path })).exactOptional(),
    programs: z.record(word, program).exactOptional(),
  })
  .check(({ value: { tools = [], prepare = [], programs = {} }, issues }) => {
    const all = [...prepare, ...tools];
    const starts = new Set(all.map(({ run: [first = ''] }) => first));
    for (const one of starts)
      if (!OWN_FILE.test(one) && !Object.hasOwn(programs, one))
        issues.push({
          code: 'custom',
          input: one,
          path: ['programs'],
          message: `unknown program ${one}; add it to programs or prefix an extension file with ./`,
        });
  });
export type SavedExtension = z.infer<typeof extension>;
export const extensionFormat = saved(FORMAT, extension);

/** An extension on this computer. */
export interface InstalledExtension extends ForPage {
  readonly id: string;
  /** Where it is, as a whole path. */
  readonly folder: string;
  readonly name: string;
  readonly version: string | undefined;
  readonly about: string | undefined;
  /** What an agent reads first, from its folder. */
  readonly guide: string | undefined;
  /** What it brings to make assets with. None when it has no asset types, or when nobody can use it. */
  readonly forAssets: ForAssets | undefined;
  readonly prepare: NonNullable<SavedExtension['prepare']>;
  readonly programs: NonNullable<SavedExtension['programs']>;
  /** Why nobody can use it, in one sentence. */
  readonly why: string | undefined;
  /** What has to be corrected before anybody changes an asset of its asset types. */
  readonly problems: readonly string[];
}

/** What is known of one that nobody can use. */
export const nothingIn = (id: string, folder: string): InstalledExtension => ({
  id,
  folder,
  name: id,
  version: undefined,
  about: undefined,
  guide: undefined,
  forAssets: undefined,
  ...NOTHING_FOR_PAGE,
  prepare: [],
  programs: {},
  why: undefined,
  problems: [],
});

/** Only this, since anything else can be newer than this glop. */
const NEEDS = z.looseObject({ name: text, needs: z.array(z.looseObject({ id: z.string(), version })) });

/** What it says in the format of this glop, which comes before every field in it. */
const inOurs = (content: string) => withoutNumber(parsed(content), FORMAT);

/** One that only a newer glop understands, whatever else is in it. */
function newer(content: string): Pick<InstalledExtension, 'name' | 'why'> | undefined {
  const { data } = NEEDS.safeParse(inOurs(content));
  const needs = data?.needs.find(({ id }) => id === GLOP)?.version;
  return data && needs !== undefined && isOlder(VERSION, needs)
    ? { name: data.name, why: `${data.name} requires glop ${needs} or newer (current: ${VERSION}). Update glop` }
    : undefined;
}

/** What the extension in `from` calls itself. None when glop can't use that. */
export function idIn(content: string, from: string): string | undefined {
  try {
    return z.looseObject({ id: about.id }).safeParse(inOurs(content)).data?.id;
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    throw new Unreadable(`Could not read ${EXTENSION} in ${from}: ${error.message}`, { cause: error });
  }
}

/** `content` is what the file of the extension `id` says, which is in `folder`. */
export function extensionIn(id: string, folder: string, content: string): InstalledExtension {
  const none = nothingIn(id, folder);
  const problems = new Problems();
  const place = `${folder}/${EXTENSION}`;
  const readable = (): SavedExtension | undefined => problems.read(extensionFormat, { text: () => content }, place);
  try {
    const known = newer(content);
    if (known) return { ...none, ...known };
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    // The one who uses it can't correct that. Anything else `readable` says as well
    if (error.format === 'other') return { ...none, why: `Could not read extension ${id}: ${error.message}` };
  }
  const said = readable();
  const all = problems.all.map(({ why }) => why);
  if (!said) return { ...none, why: `Could not read extension ${id}. Fix ${place}: ${all.join('\n')}` };
  if (said.id !== id) return { ...none, why: `${folder} now contains extension ${said.id} instead of ${id}` };
  const { name, version: its, about: when, guide, prepare = [], programs = {} } = said;
  const brings = broughtForAssets(said);
  const drawn = broughtForPage(said);
  return {
    ...none,
    name,
    version: its,
    about: when,
    guide,
    forAssets: brings.asset_types.length > 0 ? brings : undefined,
    ...drawn,
    prepare,
    programs,
    problems: [...all, ...pageProblems(drawn, brings.tag_groups ?? []), ...extensionProblems(brings)],
  };
}

/** Why a tool can't run. Somebody who works on an extension can use the rest of it while one of its tools is wrong. */
export function toolProblems(
  { forAssets: own, prepare }: InstalledExtension,
  tool: ForAssets['tools'][number],
): string[] {
  const runs = [...prepare, tool].flatMap(({ run }) =>
    (command.safeParse(run).error?.issues ?? []).map(({ message }) => `${run.join(' ')}: ${message}`),
  );
  return own ? runs.concat(rowProblems(own, tool)) : runs;
}
