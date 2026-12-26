/** Sends what somebody writes about a record. */
import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { knownSpot, type Comment, type Reply, type Spot } from '#calls/shapes/activity.ts';
import { commentId, type CommentId, type RecordId } from '#calls/shapes/ids.ts';
import { useConnection, whyNot } from './connection.ts';
import { useDraft, useWritten } from './drafts.ts';
import { useProject } from './project.ts';
import type { Takes } from './router.ts';

const LETTERS = '23456789bcdfghjkmnpqrstvwxz';
const newId = () =>
  commentId.parse(
    Array.from(crypto.getRandomValues(new Uint32Array(10)), (one) => LETTERS[one % LETTERS.length]).join(''),
  );

/** Whether you wrote it. glop refuses to change what anybody else did. */
export function useIsYours() {
  const { you } = useProject();
  return ({ who }: Pick<Reply, 'who'>) => who !== undefined && 'user' in who && who.user === you.id;
}

const replyTo = (id: CommentId) => `reply/${id}`;
const editOf = (id: CommentId) => `edit/${id}`;
const placesOf = ({ id, replies }: Comment) => [replyTo(id), ...[id, ...replies.map((one) => one.id)].map(editOf)];

/** What somebody writes about this comment. Once that is deleted, a box without words is nothing to keep. */
function useDraftOf(place: string, deleted = false) {
  const { text, write } = useDraft(place);
  return { text: deleted && (text ?? '').trim() === '' ? undefined : text, write };
}

/** Whether somebody still writes an answer to one of these comments, or changes something in it. */
export function useHasDraft(comments: readonly Comment[]) {
  const written = useWritten(comments.flatMap(placesOf));
  return (comment: Comment) => placesOf(comment).some((place) => written.has(place));
}

/** Everything that is said is signed. */
function useSigned(record: RecordId) {
  const { id: project, you } = useProject();
  return { project, name: record, by: you.id };
}

/** Says what was wrong when it could not be sent. `place` is where it is written, and nothing is left there once it is sent. */
function useSending(place: string) {
  const { refresh } = useConnection();
  const [failed, setFailed] = useState<string>();
  const { text, sent: last, send: keep, clear, failed: unkept } = useDraft(place);
  const isGoing = useRef(false); // known at once, while what is drawn hears of it a moment later
  const [sending, setSending] = useState(false);
  /**
   * `what` tells whether it is the same again. Without it nobody wrote anything new, and glop refuses the second one itself.
   * `isWriting` is whether it is what somebody wrote there.
   */
  const send = async (
    what: string | undefined,
    change: (id: CommentId) => Promise<{ version: string }>,
    isWriting = true,
  ) => {
    if (isGoing.current) return false;
    isGoing.current = true;
    setSending(true);
    const id = last && last.what === what ? last.id : newId();
    if (what !== undefined) keep({ what, id });
    try {
      const { version } = await change(id);
      setFailed(undefined);
      if (isWriting) clear(text);
      refresh(version);
      return true;
    } catch (error) {
      setFailed(error instanceof Error ? whyNot(error) : String(error));
      return false;
    } finally {
      isGoing.current = false;
      setSending(false);
    }
  };
  return { failed: failed ?? unkept, sending, send };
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
    send(JSON.stringify([text, about]), (id) => {
      if (!about) return mutateAsync({ ...signed, id, text });
      const { spot, ...at } = about;
      const on = { ...at, ...(spot && { spot: knownSpot.parse(spot) }) };
      return mutateAsync({ ...signed, id, text, on });
    });
  return { ...sent, add };
}

/** What somebody answers a comment with. */
export function useAnswer(record: RecordId, { id: comment, deleted }: Reply) {
  const { ask } = useConnection();
  const place = replyTo(comment);
  const signed = { ...useSigned(record), comment };
  const { mutateAsync: reply } = useMutation(ask.reply.mutationOptions());
  const { mutateAsync: resolve } = useMutation(ask.resolve.mutationOptions());
  const { mutateAsync: reopen } = useMutation(ask.reopen.mutationOptions());
  const { write, text } = useDraftOf(place, deleted);
  const { send, ...sent } = useSending(place);
  const changes = { reply, resolve, reopen };
  const answer = async (how: keyof typeof changes, words: string) => {
    const what = words === '' ? undefined : JSON.stringify([how, words]);
    await send(what, (id) => changes[how]({ ...signed, id, ...(words !== '' && { text: words }) }));
  };
  return { ...sent, text, write, answer };
}

/** Changes what you said yourself, or deletes it. */
export function useOwnComment(record: RecordId, { id: comment, deleted }: Reply) {
  const { ask } = useConnection();
  const signed = { ...useSigned(record), comment };
  const { mutateAsync: edit } = useMutation(ask.editComment.mutationOptions());
  const { mutateAsync: remove } = useMutation(ask.deleteComment.mutationOptions());
  const place = editOf(comment);
  const { text, write } = useDraftOf(place, deleted);
  const { send, ...sent } = useSending(place);
  return {
    ...sent,
    text,
    write,
    edit: (words: string) => send(undefined, () => edit({ ...signed, text: words })),
    remove: () => send(undefined, () => remove(signed), false),
  };
}
