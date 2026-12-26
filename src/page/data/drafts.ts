/** What somebody writes on this page, wherever a box for it is. */
import { useSyncExternalStore } from 'react';
import type { Spot } from '#calls/shapes/activity.ts';
import { useConnection } from './connection.ts';
import { useProject } from './project.ts';
import type { Draft } from './unsent.ts';

function useUnsent() {
  const { id, you } = useProject();
  return useConnection().unsentBy(you.id, id);
}

/** What is written at this place, and how to change it. Without words the box is closed. */
export function useDraft(place: string) {
  const unsent = useUnsent();
  const draft = useSyncExternalStore(unsent.listen, () => unsent.get(place));
  const failed = useSyncExternalStore(unsent.listen, () => unsent.failed(place));
  return {
    ...draft,
    failed,
    write: (text?: string) => unsent.change(place, { text }),
    hold: (spot?: Spot) => unsent.change(place, { spot }),
    /** Says what is about to be sent. */
    send: (sent: Draft['sent']) => unsent.change(place, { sent }, true),
    /** Once `text` was sent. */
    clear: (text: string | undefined) => unsent.clear(place, text),
  };
}

/** Those of these places at which something is written. */
export function useWritten(places: readonly string[]) {
  const unsent = useUnsent();
  // As one text, so it is the same until something changes
  return new Set(useSyncExternalStore(unsent.listen, () => places.filter(unsent.isWritten).join('\n')).split('\n'));
}
