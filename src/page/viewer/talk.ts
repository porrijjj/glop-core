/** The comments on a file, and what somebody is about to add to them. */
import type { ReactNode } from 'react';
import type { Comment, Spot } from '#calls/shapes/activity.ts';
import type { Pin } from '#page/pieces/file-type.ts';

export interface Talk {
  readonly comments: readonly Comment[];
  /** Whether somebody still writes an answer to it, or changes something in it. */
  readonly hasDraft: (comment: Comment) => boolean;
  /** Draws one with its replies. What it points at stands before when it was written. */
  readonly draw: (comment: Comment, spot?: string) => ReactNode;
  /** Once it is sent, nothing of it is written here any more. Gives back whether it was. Left out where nobody can write. */
  readonly add?: (text: string, spot?: Spot) => Promise<boolean>;
  /** It is on its way. */
  readonly sending: boolean;
  /** Why the last one was not. */
  readonly failed?: string | undefined;
  /** What is written so far, and what it is about. */
  readonly text: string;
  readonly write: (text: string) => void;
  readonly spot: Spot | undefined;
  readonly hold: (spot?: Spot) => void;
  /** The one somebody chose, whose spot the file goes to. */
  readonly chosen: string | undefined;
  readonly choose: (id?: string) => void;
}

/** The pin of what somebody is about to say. */
export const DRAFT = 'draft';

/** Whether somebody still has to do something about it. */
export const isOpen = ({ resolved, deleted }: Pick<Comment, 'resolved' | 'deleted'>) => !resolved && !deleted;

const placeOf = (comment: Comment) => (comment.deleted ? 2 : isOpen(comment) ? 0 : 1);

/** Each has its number here and in the file, the resolved ones after all others, and then those that are deleted. */
export const numbered = (comments: readonly Comment[]) =>
  comments.toSorted((a, b) => placeOf(a) - placeOf(b)).map((comment, i) => ({ comment, number: String(i + 1) }));

/** A resolved comment leaves the file, and is back in it while somebody has chosen it. */
export function pinsOf(comments: readonly Comment[] = [], spot?: Spot, chosen?: string): Pin[] {
  const pins = numbered(comments).flatMap(({ comment: { id, file, resolved, deleted, text = '' }, number }) =>
    file?.spot && !deleted && (!resolved || id === chosen) ? [{ id, number, text, spot: file.spot, resolved }] : [],
  );
  return spot ? [...pins, { id: DRAFT, number: '+', text: 'New comment', spot, resolved: false, isNew: true }] : pins;
}
