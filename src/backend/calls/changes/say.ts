/** Saves what somebody says about a record, whether it is a comment or answers one. */
import type { Before } from '#backend/calls/does.ts';
import { Refused } from '#backend/cache/refused.ts';
import type { Change } from '#backend/files/change.ts';
import { sentAs } from '#backend/files/drafts.ts';
import type { TaskEvent } from '#backend/files/events.ts';
import { commented, showsSame } from '#backend/files/listed.ts';
import { changeable, type Named } from './changeable.ts';
import { shownComment } from './shown-comment.ts';
import { signedBy } from './signed.ts';

type Commented = Extract<TaskEvent, { what: 'commented' }>;
type Answering = Pick<Commented, 'answers' | 'resolved'>;
type About = Pick<Commented, 'file'>;

export interface Said {
  readonly name: string;
  readonly text?: string | undefined;
  readonly files?: readonly string[] | undefined;
  readonly id?: string | undefined;
  /** What it was written as. */
  readonly draft?: string | undefined;
  readonly by?: string | undefined;
  readonly info?: Readonly<Record<string, string>> | undefined;
}

/** The ID of what is saved already, because somebody sent it twice. */
function sentBefore(
  { saved }: Named,
  id: string | undefined,
  { text, files }: Said,
  { answers, resolved }: Answering,
  all: Change,
): string | undefined {
  const before = saved.events.find((event) => event.id === id);
  if (!before) return undefined;
  const isSame =
    before.what === 'commented' &&
    before.text === text &&
    before.answers === answers &&
    before.resolved === resolved &&
    showsSame(saved, before, files, all);
  if (!isSame) throw new Refused(`ID ${id} is already in use`);
  return id;
}

/** `about` says which file it is about, and refuses what can't be said. */
export function say(now: Before, takes: Said, all: Change, answering: Answering, about: (one: Named) => About) {
  const one = changeable(now, takes.name);
  const { record, saved } = one;
  const { text, files, draft } = takes;
  const wanted = draft !== undefined && text !== undefined ? sentAs({ id: draft, text }, answering.resolved) : takes.id;
  const who = signedBy(now, takes);
  const save = () => {
    const said = { what: 'commented', who, ...(text !== undefined && { text }), ...about(one), ...answering } as const;
    return commented(saved, { ...said, ...(files && { files }), ...(wanted !== undefined && { id: wanted }) }, all);
  };
  const id = sentBefore(one, wanted, takes, answering, all) ?? save();
  return shownComment(record.id, answering.answers ?? id);
}
