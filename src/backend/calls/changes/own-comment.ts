/** Lets people change what they said themselves. The words from before stay in the file of the comment, and nobody sees them. */
import { isSavedAs } from '#backend/cache/kept.ts';
import { Refused } from '#backend/cache/refused.ts';
import type { Before, Changes } from '#backend/calls/does.ts';
import { sentAs } from '#backend/files/drafts.ts';
import { commentsOf } from '#backend/files/now.ts';
import { calledOf } from '#backend/files/who.ts';
import type { calls } from '#calls/list.ts';
import { changeable } from './changeable.ts';
import { shownComment } from './shown-comment.ts';
import { signedBy } from './signed.ts';

type Takes = Parameters<Changes<typeof calls.deleteComment>>[1];

/** Nobody can change what others said, or that a comment was resolved. */
function ownSaid(now: Before, takes: Takes) {
  const { comment: id, name } = takes;
  const { record, saved } = changeable(now, name);
  const one = commentsOf(saved).find((comment) => comment.id === id);
  if (!one) throw new Refused(`${saved.text.name} has no comment ${id}`);
  if (one.deleted) throw new Refused(`Comment ${id} was deleted`);
  const who = signedBy(now, takes);
  if (one.who?.by !== calledOf(who))
    throw new Refused(`Comment ${id} belongs to another user. You can only edit or delete your own comments`);
  if ((one.text ?? one.files) === undefined) throw new Refused(`Comment ${id} has no text or files to edit or delete`);
  return { saved, one, event: { who, comment: id }, shown: shownComment(record.id, one.answers ?? id) };
}

export const editComment: Changes<typeof calls.editComment> = (now, takes, all) => {
  const { saved, one, event, shown } = ownSaid(now, takes);
  const { text, draft } = takes;
  if (text === one.text) return shown;
  const id = draft === undefined ? undefined : sentAs({ id: draft, text });
  // Whoever goes back to words they have saved before wants them once more
  const isNew = id !== undefined && !isSavedAs(now.db, saved.place, id);
  all.happened(saved.kind, saved.place, { what: 'comment edited', ...event, text }, isNew ? id : undefined);
  return shown;
};

export const deleteComment: Changes<typeof calls.deleteComment> = (now, takes, all) => {
  const { saved, event, shown } = ownSaid(now, takes);
  all.happened(saved.kind, saved.place, { what: 'comment deleted', ...event });
  return shown;
};
