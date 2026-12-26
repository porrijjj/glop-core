/** The comments on a file at one place, for the viewer to show. */
import type { Comment } from '#calls/shapes/activity.ts';
import type { File } from '#calls/shapes/files.ts';
import type { RecordId, StepId } from '#calls/shapes/ids.ts';
import { useHasDraft, useNewComment } from '#page/data/comments.ts';
import { useDraft } from '#page/data/drafts.ts';
import { memory, useMemory } from '#page/data/memory.ts';
import type { Talk } from '#page/viewer/talk.ts';
import type { Shown } from '#page/views/facts.tsx';
import { aboutFile, Said } from '#page/views/said.tsx';

interface Known {
  shown: Shown;
  file: File;
  /** The step it is a file of. */
  of: { record: RecordId; step: StepId };
  comments: readonly Comment[];
}

/** What somebody has started is there wherever they open the same file. */
const draftOf = (path: string, { record, step }: Known['of']) => `file/${record}/${step}/${path}`;

export function useTalk(place: string, { shown, file, of, comments }: Known): Talk {
  const draft = draftOf(file.path, of);
  const { text = '', spot, write, hold } = useDraft(draft);
  const [chosen, choose] = useMemory(memory.chosen, place);
  const { failed, sending, add } = useNewComment(of.record, draft);
  const hasDraft = useHasDraft(of.record, comments);
  const { path, mark } = file;
  return {
    comments,
    hasDraft,
    draw: (comment, where) => (
      <Said shown={shown} record={of.record} comment={comment} facts={aboutFile(comment, where)} />
    ),
    ...(mark !== undefined && {
      add: (words, at) => add(words, { path, mark, step: of.step, ...(at && { spot: at }) }),
    }),
    failed,
    sending,
    text,
    write,
    spot,
    hold,
    chosen,
    choose,
  };
}
