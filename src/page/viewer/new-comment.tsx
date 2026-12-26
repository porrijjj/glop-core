/** The box for a new comment on a file, and the button to point at a spot in it. */
import { Suspense, use, useEffect, useRef, type RefObject } from 'react';
import type { FileTypeId } from '#calls/shapes/ids.ts';
import { Button } from '#page/pieces/button.tsx';
import { Joined } from '#page/pieces/joined.tsx';
import { TextBox } from '#page/pieces/text-box.tsx';
import type { Aim } from './aim.ts';
import { saySpot } from './spot-words.ts';
import { DRAFT, type Talk } from './talk.ts';
import { useLookOf } from './types.ts';

interface Props {
  type: FileTypeId | null;
  talk: Talk;
  aim: Aim;
  clips: readonly string[];
}

export function NewComment({ type, talk: { text, write, spot, hold, add, sending, failed }, aim, clips }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  const isHeld = aim.chosen === DRAFT;
  useEffect(() => {
    if (isHeld) goTo(box);
  }, [isHeld]);
  const send = () => {
    const words = text.trim();
    if (words !== '') void add?.(words, spot);
  };
  const letGo = () => {
    hold();
    goTo(box); // since the button goes
  };
  return (
    <div className="grid gap-2">
      <TextBox
        ref={box}
        label={spot ? 'Comment on this spot' : 'Add a comment'}
        value={text}
        onChange={write}
        onSend={send}
        sending={sending}
        {...(failed !== undefined && { failed })}
      />
      <div className="flex items-center gap-2">
        {type !== null && (
          <Suspense>
            <PointAt type={type} held={saySpot(spot, clips)} letGo={letGo} aim={aim} />
          </Suspense>
        )}
        <span className="ml-auto flex-none">
          <Button look="main" label="Add comment" onClick={send}>
            Add
          </Button>
        </span>
      </div>
    </div>
  );
}

function goTo({ current }: RefObject<HTMLElement | null>) {
  current?.focus({ preventScroll: true });
  current?.scrollIntoView({ block: 'nearest' });
}

interface PointProps extends Pick<Props, 'aim'> {
  type: FileTypeId;
  /** The spot it has, in words. */
  held: string | undefined;
  letGo: () => void;
}

/** Once there is a spot it says which, joined with an X that lets go of it. */
function PointAt({ type, held, letGo, aim: { pointing, turn } }: PointProps) {
  if (use(useLookOf()(type))?.hint === undefined) return null;
  const label = pointing ? 'Cancel (Esc)' : held === undefined ? 'Mark a spot' : 'Change spot';
  if (held === undefined) return <Button icon="target" label={label} on={pointing} onClick={turn} />;
  return (
    <Joined>
      <Button icon="target" label={label} on={pointing} onClick={turn}>
        <span className="cut-short">{held}</span>
      </Button>
      <Button icon="close" label="Clear spot" onClick={letGo} />
    </Joined>
  );
}
