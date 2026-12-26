/** Sends what somebody writes about a record. */
import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { knownSpot, type Comment, type Reply, type Spot } from '#calls/shapes/activity.ts';
import type { CommentId, DraftId, RecordId } from '#calls/shapes/ids.ts';
import { useConnection, whyNot } from './connection.ts';
import { useDraft, useWritten } from './drafts.ts';
import { useProject } from './project.ts';
import type { Takes } from './router.ts';

/** Whether you wrote it. glop refuses to change what anybody else did. */
export function useIsYours() {
  const { you } = useProject();
  return ({ who }: Pick<Reply, 'who'>) => who !== undefined && 'user' in who && who.user === you.id;
}

const replyTo = (record: RecordId, id: CommentId) => `reply/${record}/${id}`;
const editOf = (record: RecordId, id: CommentId) => `edit/${record}/${id}`;
const placesOf = (record: RecordId, { id, replies }: Comment) => [
  replyTo(record, id),
  ...[id, ...replies.map((one) => one.id)].map((one) => editOf(record, one)),
];

/** What somebody writes about this comment. Once that is deleted, a box without words is nothing to keep. */
function useDraftOf(place: string, deleted = false) {
  const { text, write } = useDraft(place);
  return { text: deleted && (text ?? '').trim() === '' ? undefined : text, write };
}

/** Whether somebody still writes an answer to one of these comments, or changes something in it. */
export function useHasDraft(record: RecordId, comments: readonly Comment[]) {
  const written = useWritten(comments.flatMap((comment) => placesOf(record, comment)));
  return (comment: Comment) => placesOf(record, comment).some((place) => written.has(place));
}

/** Everything that is said is signed. */
function useSigned(record: RecordId) {
  const { id: project, you } = useProject();
  return { project, name: record, by: you.id };
}

/**
 * Says what was wrong when it could not be sent. `place` is where it is written, and nothing is left there once it is sent.
 * What is sent says which draft it is, so glop saves it only once, also when nobody heard of it the first time.
 */
function useSending(place: string) {
  const { refresh } = useConnection();
  const [failed, setFailed] = useState<{ why: string; isWritten: boolean }>();
  const { id, text, clear, failed: unkept } = useDraft(place);
  const isGoing = useRef(false); // known at once, while what is drawn hears of it a moment later
  const [sending, setSending] = useState(false);
  /** `isWriting` is whether it is what somebody wrote there. */
  const send = async (change: (draft?: DraftId) => Promise<{ version: string }>, isWriting = true) => {
    if (isGoing.current) return false;
    isGoing.current = true;
    setSending(true);
    try {
      const { version } = await change(id);
      setFailed(undefined);
      if (isWriting) clear(text);
      refresh(version);
      return true;
    } catch (error) {
      const why = error instanceof Error ? whyNot(error) : String(error);
      setFailed({ why, isWritten: isWriting && text !== undefined });
      return false;
    } finally {
      isGoing.current = false;
      setSending(false);
    }
  };
  // Words that are gone were sent after all
  const isOver = failed?.isWritten === true && text === undefined;
  return { failed: isOver ? undefined : (failed?.why ?? unkept), sending, send };
}

/** The file somebody comments on, as they see it, and where in it. */
interface About extends Pick<Exclude<Takes<'comment'>['on'], string | undefined>, 'path' | 'step' | 'mark'> {
  spot?: Spot;
}

/** Adds a comment on a record, or on a file of it. It gives back whether it was sent. */
export function useNewComment(record: RecordId, place: string) {
  const { ask } = useConnection();
  const signed = useSigned(record);
  const { mutateAsync } = useMutation(ask.comment.mutationOptions());
  const { send, ...sent } = useSending(place);
  const add = (text: string, about?: About) =>
    send((draft) => {
      if (!about) return mutateAsync({ ...signed, draft, text });
      const { spot, ...at } = about;
      const on = { ...at, ...(spot && { spot: knownSpot.parse(spot) }) };
      return mutateAsync({ ...signed, draft, text, on });
    });
  return { ...sent, add };
}

/** What somebody answers a comment with. */
export function useAnswer(record: RecordId, { id: comment, deleted }: Reply) {
  const { ask } = useConnection();
  const place = replyTo(record, comment);
  const signed = { ...useSigned(record), comment };
  const { mutateAsync: reply } = useMutation(ask.reply.mutationOptions());
  const { mutateAsync: resolve } = useMutation(ask.resolve.mutationOptions());
  const { mutateAsync: reopen } = useMutation(ask.reopen.mutationOptions());
  const { write, text } = useDraftOf(place, deleted);
  const { send, ...sent } = useSending(place);
  const changes = { reply, resolve, reopen };
  const answer = (how: keyof typeof changes, words: string) =>
    send((draft) => changes[how]({ ...signed, ...(words !== '' && { draft, text: words }) }));
  return { ...sent, text, write, answer };
}

/** Changes what you said yourself, or deletes it. */
export function useOwnComment(record: RecordId, { id: comment, deleted }: Reply) {
  const { ask } = useConnection();
  const signed = { ...useSigned(record), comment };
  const { mutateAsync: edit } = useMutation(ask.editComment.mutationOptions());
  const { mutateAsync: remove } = useMutation(ask.deleteComment.mutationOptions());
  const place = editOf(record, comment);
  const { text, write } = useDraftOf(place, deleted);
  const { send, ...sent } = useSending(place);
  return {
    ...sent,
    text,
    write,
    edit: (words: string) => send(() => edit({ ...signed, text: words })),
    remove: () => send(() => remove(signed), false),
  };
}
