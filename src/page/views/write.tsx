/** The box above the log of a record. What you write there shows as part of the log. */
import type { RecordId } from '#calls/shapes/ids.ts';
import { useNewComment } from '#page/data/comments.ts';
import { useDraft } from '#page/data/drafts.ts';
import { NewComment } from '#page/pieces/comment.tsx';

export function Write({ record }: { record: RecordId }) {
  const place = `say/${record}`;
  const { text = '', write } = useDraft(place);
  const { failed, sending, add } = useNewComment(record, place);
  return (
    <NewComment
      label="Write a comment"
      text={text}
      onChange={write}
      onSend={(words) => void add(words)}
      sending={sending}
      {...(failed !== undefined && { failed })}
    />
  );
}
