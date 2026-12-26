/** Everything somebody can do with comments. */
import { z } from 'zod';
import { call, inProject, record, signed, version } from './call.ts';
import { comment as written, knownSpot, spot } from './shapes/activity.ts';
import { anyPath, commentId, mark, path, recordId, stepId, words } from './shapes/ids.ts';

/** `file` is what can be named to show with it. */
const said = (file: typeof path) => ({
  text: words.optional().describe('Comment text, in Markdown. Optional when you pass files'),
  files: z
    .array(file)
    .min(1, 'provide at least one file or omit this option')
    .optional()
    .describe('Project file paths or web URLs to attach to the comment'),
});
const saysNothing = { error: 'provide comment text or at least one file' };

const fileOfAsset = z.strictObject({
  path: path.describe('Asset file path, or file name if unique'),
  step: stepId.optional().describe('Step containing the file. Omit to use the first matching step'),
  mark: mark.optional().describe('SHA-256 fingerprint of the file version reviewed. Defaults to the current file'),
  spot: knownSpot.optional().describe('Location or timestamp inside the file'),
});

const newId = commentId.optional().describe('Optional idempotency ID so retries do not duplicate the comment');

const answering = {
  ...inProject,
  name: record,
  comment: commentId.describe('The comment'),
  id: newId,
  ...signed,
};

/** The comment with all its replies, also when only one of those changed. */
const gives = z.object({ version, comment: written });

const commenting = (file: typeof path) =>
  z
    .strictObject({
      ...inProject,
      name: record,
      ...said(file),
      on: fileOfAsset
        .or(fileOfAsset.shape.path.transform((one): z.output<typeof fileOfAsset> => ({ path: one })))
        .optional()
        .describe('Asset file path, or file name if unique'),
      id: newId,
      ...signed,
    })
    .refine((one) => (one.text ?? one.files) !== undefined, saysNothing);

export const comment = call({
  kind: 'change',
  help: 'Add a comment to an epic, task, or asset',
  words: ['name', 'text'],
  takes: commenting(path),
  fromTerminal: commenting(anyPath),
  gives,
});

const replying = (file: typeof path) =>
  z.strictObject({ ...answering, ...said(file) }).refine((one) => (one.text ?? one.files) !== undefined, saysNothing);

export const reply = call({
  kind: 'change',
  help: 'Reply to a comment',
  words: ['name', 'comment', 'text'],
  takes: replying(path),
  fromTerminal: replying(anyPath),
  gives,
});

export const resolve = call({
  kind: 'change',
  help: 'Resolve a comment',
  words: ['name', 'comment', 'text'],
  takes: z.strictObject({ ...answering, text: words.optional().describe('Optional note on what changed') }),
  gives,
});

export const reopen = call({
  kind: 'change',
  help: 'Reopen a comment',
  words: ['name', 'comment', 'text'],
  takes: z.strictObject({ ...answering, text: words.optional().describe('Optional note on why it was reopened') }),
  gives,
});

const own = { ...inProject, name: record, comment: commentId.describe('ID of your comment or reply'), ...signed };

export const editComment = call({
  kind: 'change',
  help: 'Edit the text of your own comment or reply',
  words: ['name', 'comment', 'text'],
  takes: z.strictObject({
    ...own,
    text: words.describe('Replacement comment text in Markdown. Attached files are kept'),
  }),
  gives,
});

export const deleteComment = call({
  kind: 'change',
  help: 'Delete your own comment or reply',
  words: ['name', 'comment'],
  takes: z.strictObject(own),
  gives,
});

/** What somebody writes and hasn't sent. It is on this computer only, and in no project. */
const draft = z.strictObject({
  text: words,
  /** What in a file it is about. */
  spot: spot.exactOptional(),
  /**
   * What was sent and nobody knows to be saved, with the ID it had. Sent again as it was, it has that ID again, so glop saves
   * it only once also when only its answer was lost.
   */
  sent: z.object({ what: z.string(), id: commentId }).exactOptional(),
});
export type Draft = z.infer<typeof draft>;

/** Whoever writes. */
const by = recordId.describe('User ID');

export const drafts = call({
  kind: 'watch',
  help: 'List unsent comments',
  takes: z.strictObject({ ...inProject, by }),
  /** All of them, by where they are written. None for anybody but the user of this computer. */
  gives: z.object({ drafts: z.record(z.string(), draft), why: z.string().exactOptional() }),
});

export const keepDraft = call({
  kind: 'change',
  help: 'Keep an unsent comment',
  takes: z.strictObject({
    ...inProject,
    by,
    place: words.describe('Where it is written'),
    was: z.array(z.string()).describe('What it said before, as far as this window knows'),
    draft: draft.nullable().describe('What it says now. None forgets it'),
  }),
  /** What another window wrote there meanwhile. Then nothing was changed. */
  gives: z.object({ other: draft.exactOptional() }),
});
