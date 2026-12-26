/**
 * What can happen to a task or an asset. Each event is a file of its own that nobody ever changes, so it leaves out what it
 * has nothing to say about. `formats.ts` says what the number is.
 */
import { z } from 'zod';
import { address } from '#calls/shapes/address.ts';
import { saved } from './json.ts';
import {
  anything,
  evidence,
  file,
  hash,
  id,
  kept,
  link,
  moment,
  path,
  somebody,
  step,
  text,
  who,
  word,
} from './pieces.ts';

/** Without it, an event happened when its name says. */
const later = { happened_at: moment.exactOptional() };

const event = <What extends string, Shape extends z.ZodRawShape>(what: What, shape: Shape) =>
  z.strictObject({ what: z.literal(what), ...later, who: who.exactOptional(), ...shape });

/** An event that somebody has to answer for. */
const signed = <What extends string, Shape extends z.ZodRawShape>(what: What, shape: Shape) =>
  z.strictObject({ what: z.literal(what), ...later, who, ...shape });

const said = {
  text: text.exactOptional(),
  /**
   * The file of an asset it is about, exactly as it was. Only the type of the file knows what a spot in it says, so any is
   * valid here.
   */
  file: z.strictObject({ step, path, sha256: hash, spot: anything.exactOptional() }).exactOptional(),
  /** The comment it answers, which answers none itself. */
  answers: id.exactOptional(),
  /** Resolves the comment it answers, or reopens it. */
  resolved: z.boolean().exactOptional(),
};
interface Said {
  readonly [field: string]: unknown;
}
const comment = <Format extends z.ZodType<Said>>(format: Format) =>
  format
    .refine((one) => (one['text'] ?? one['files'] ?? one['resolved']) !== undefined, {
      error: 'comment must include text, files, or a resolved status',
    })
    .refine((one) => one['resolved'] === undefined || one['answers'] !== undefined, {
      error: 'only a reply can resolve or reopen a comment',
    })
    .refine((one) => one['file'] === undefined || one['answers'] === undefined, {
      error: 'a reply cannot set its own file target',
    });
const listing = <Shown extends z.ZodType>(shown: Shown) =>
  z
    .array(z.union([link, shown]))
    .readonly()
    .exactOptional();
/** A task has a copy of its own of each file somebody shows. */
const commentOnTask = comment(event('commented', { ...said, files: listing(file) }));
/** Those of an asset stay where they are, so only a fingerprint says what somebody showed. */
const commentOnAsset = comment(event('commented', { ...said, files: listing(kept) }));

/** Whoever wrote a comment has written it anew. The files it shows stay. */
const commentEdited = signed('comment edited', { comment: id, text });
/** Whoever wrote a comment has taken it back. Its words stay only in the event that made it. */
const commentDeleted = signed('comment deleted', { comment: id });

/** The record stays with everything that happened to it, and nobody sees it any more. */
const deleted = event('deleted', {});

export const taskEvent = saved(
  1,
  z.discriminatedUnion('what', [
    event('created', { to: word }),
    event('moved', { to: word }),
    event('assigned', { to: somebody.nullable() }),
    commentOnTask,
    commentEdited,
    commentDeleted,
    deleted,
  ]),
);

/**
 * What this took the place of when somebody wrote it, which is one, or several to bring together what two branches did.
 * Nothing when it is the first.
 */
const follows = z.array(id).min(1).readonly().exactOptional();

/**
 * The revision a step had then, as the answer of the command gave it. Nothing can work it out later, since plans and other
 * steps go on. None when nobody knows it, such as in a project from an older version.
 */
const named = { revision: hash.exactOptional() };

/**
 * A result and a review name the hand-in they are about, and that of every step it was built on then. So one that arrives
 * late never counts for newer files. Whether two hand-ins are the same is worked out from what they hold.
 */
const judged = {
  step,
  hand_in: id,
  built_on: z.record(step, id).exactOptional(),
  finding: text,
  data: anything.exactOptional(),
};

export const assetEvent = saved(
  1,
  z.discriminatedUnion('what', [
    event('created', {}),
    signed('canceled', { why: text }),
    event('resumed', {}),
    /** Who works on a step, or nobody any more. Whoever hands in its files is their maker. */
    event('assigned', { step, to: somebody.nullable() }),
    /** The files someone is still changing. They take the place of those named before. */
    event('live', { step, follows, files: z.array(z.union([link, file])).readonly() }),
    /** The files of a step, in place of all it had. */
    signed('handed in', {
      step,
      ...named,
      follows,
      files: z
        .array(z.union([link, kept]))
        .min(1)
        .readonly(),
      attachments: z.array(kept).readonly().exactOptional(),
      note: text.exactOptional(),
    }),
    event('validated', {
      ...judged,
      follows,
      validation: word,
      outcome: z.enum(['pass', 'fail', 'open']),
      file: z.union([address, path]).exactOptional(),
      where: text.exactOptional(),
      evidence: z.array(evidence).min(1).readonly().exactOptional(),
    }),
    signed('reviewed', {
      ...judged,
      ...named,
      /** The reviews it takes the place of. */
      follows,
      verdict: z.enum(['approved', 'needs changes']),
      /** What the reviewer was then. */
      user_type: z.enum(['person', 'agent']),
      /** The results the reviewer saw. Any other isn't covered. */
      results: z.array(id),
      evidence: z.array(kept).min(1).readonly().exactOptional(),
    }),
    commentOnAsset,
    commentEdited,
    commentDeleted,
    deleted,
  ]),
);

/** The way they are saved. */
export type SavedTaskEvent = z.infer<typeof taskEvent.says>;
export type SavedAssetEvent = z.infer<typeof assetEvent.says>;

/** What became of a comment since. A deleted one has no words and no files any more. */
interface Since {
  readonly edited?: true;
  readonly deleted?: true;
}
/** As it is known once everything is read, where each comment is as it is now. `said.ts` works that out. */
type Known<Event extends { what: string }> =
  | Exclude<Event, { what: 'commented' | 'comment edited' | 'comment deleted' }>
  | (Extract<Event, { what: 'commented' }> & Since);
export type TaskEvent = Known<SavedTaskEvent>;
export type AssetEvent = Known<SavedAssetEvent>;
