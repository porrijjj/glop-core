/**
 * Changes the saved files of a project. Everything is looked up, chosen and saved while no other program can change it.
 *
 * All of a change is collected first and saved at the end.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Change } from './change.ts';
import { type Fingerprints, ofDownloaded } from './fingerprints.ts';
import { refuseOther, refuseUnknown } from './fits.ts';
import { aside, atOnce, type Flushing } from './flushed.ts';
import { BRIEFLY, Lock, locked, PATIENCE } from './lock.ts';
import { PROJECT } from './places.ts';
import { flushingInWords, inWords, isUnfinished, settle, writeAll } from './write.ts';

/**
 * Undoes what a program left halfway when it was stopped, so that nobody ever sees half of a change. While another program is
 * in the middle of one, the project is busy.
 */
export function settleFirst(root: string): void {
  if (isUnfinished(root)) locked(root, () => inWords(root, () => settle(root)), BRIEFLY);
}

/** Nothing was saved yet, because the large files of the change have to be read first. */
export class Unread extends Error {
  override name = 'Unread';
}

/** What was decided without knowing what is in every file counts for nothing, also when it was to refuse. */
function known<Of>(fingerprints: Fingerprints | undefined, work: () => Of): Of {
  try {
    return work();
  } finally {
    // oxlint-disable-next-line no-unsafe-finally -- it is meant to take the place of whatever came out
    if (fingerprints?.isMissing === true) throw new Unread();
  }
}

/**
 * It also gets how often a glop was done with changing the project before. None when one was stopped halfway, since nobody
 * counted what that did.
 */
type Work<Of> = (change: Change, changes: number | undefined) => Of;

function* saving<Of>(root: string, work: Work<Of>, patience: number, fingerprints?: Fingerprints): Flushing<Of> {
  const says = () => readFileSync(join(root, PROJECT), 'utf8');
  refuseOther(says); // before anything is written for the lock
  const lock = new Lock(root, patience);
  let isChanged = true; // until it is known that nothing was
  try {
    refuseOther(says); // Git can have brought another one meanwhile
    const isSettled = settle(root);
    isChanged = isSettled;
    refuseUnknown(says);
    const all = new Change(root, ofDownloaded(root, fingerprints?.of));
    const result = known(fingerprints, () => work(all, isSettled ? undefined : lock.changes));
    if (all.copies.length + all.writes.length > 0) {
      isChanged = true;
      yield* writeAll(root, all.copies, all.writes);
    }
    return result;
  } finally {
    lock.letGo(isChanged);
  }
}

/** Saves what `work` adds to the change, or nothing when it refuses. `fingerprints` are those that only `read` reads. */
export const change = <Of>(root: string, work: Work<Of>, fingerprints?: Fingerprints): Of =>
  atOnce(flushingInWords(root, saving(root, work, PATIENCE, fingerprints)));

/**
 * The same while everything else goes on. Nothing has changed before all of it is on the disk, and from then on there is no
 * stop, so nothing here ever sees half of it. While somebody else changes the project it is refused as busy.
 */
export const changeAside = <Of>(root: string, work: Work<Of>, fingerprints?: Fingerprints): Promise<Of> =>
  aside(flushingInWords(root, saving(root, work, BRIEFLY, fingerprints)));
