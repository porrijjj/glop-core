/** Takes in what changed in the files of a project since the last time. */
import { readShared, type Shared } from '#backend/files/read.ts';
import { hashOf } from './content.ts';
import { atOnce, type Database, type Steps } from './database.ts';
import { type Installed, type Seen, typesFor } from './from.ts';
import { told } from './made/unreadable.ts';
import { isAnyBroughtChanged, Media } from './media.ts';
import { newVersion, note, setNote, versionOf } from './notes.ts';
import { Records, type Source, sourcesIn } from './records.ts';
import { setupOf } from './setup.ts';
import { compared, Texts } from './texts.ts';

/** The same as long as the `Setup` that comes of it is, given the same extensions on this computer. */
const markOf = ({ project, statuses, properties, users, tags }: Shared): string =>
  hashOf(JSON.stringify([project?.extensions, statuses, properties, [...users], [...tags]]));

/**
 * Gives the version of what is there now. None when somebody took in something since the files were seen, so that nothing
 * newer is ever taken out again. When that is all that was seen, there is nothing left to do.
 */
export const takingIn = (db: Database, root: string, installed: Installed, seen?: Seen): Steps<string | undefined> =>
  db.changing(function* newer() {
    const isOlder = seen !== undefined && versionOf(db) !== seen.since;
    return isOlder && seen.events ? undefined : yield* allOf(db, root, installed, seen, isOlder);
  });
export const takeIn = (...from: Parameters<typeof takingIn>): string | undefined => atOnce(takingIn(...from));

const hashOfInstalled = (installed: Installed): string => hashOf(JSON.stringify(installed));

/** Whether there is something new to take in outside of the project. */
export const isOtherInstalled = (db: Database, root: string, installed: Installed): boolean =>
  note(db, 'installed') !== hashOfInstalled(installed) || isAnyBroughtChanged(db, root, installed);

function* allOf(
  db: Database,
  root: string,
  installed: Installed,
  seen: Seen | undefined,
  isOlder: boolean,
): Steps<string | undefined> {
  if (seen?.events) yield* compared(db, root, seen.events);
  const texts = new Texts(root, db, seen);
  if (isOlder && texts.changed.size > 0) return undefined;
  texts.refuseOther();
  const media = new Media(root, installed, db, seen?.contents);
  const before = sourcesIn(db);
  const known = hashOfInstalled(installed);
  const isNew = note(db, 'installed') !== known;
  const isOld = ({ mark, listed }: Source) => mark === '' || listed.some(media.isChanged);
  const shut = JSON.stringify([...texts.shut]);
  const isOtherShut = note(db, 'shut') !== shut;
  if (!isNew && !isOtherShut && texts.changed.size === 0 && ![...before.values()].some(isOld)) return versionOf(db);
  if (isOlder) return undefined;

  const { value, problems } = readShared(texts);
  const setup = setupOf(value, installed);
  const types = typesFor(installed, setup);
  const records = new Records(db, { texts, media, setup, types }, before);
  const shared = `${known} ${markOf(value)}`;
  const isOther = note(db, 'shared') !== shared;
  if (isOther) records.users();
  const wrong = yield* records.take(shared);
  media.contents.refuseUnread();
  const changed = records.finish();
  texts.save();
  const isNews = media.save(db) || texts.isNews();
  setNote(db, 'installed', known);
  setNote(db, 'shared', shared);
  setNote(db, 'shut', shut);
  const notices = JSON.stringify([...told(problems), ...setup.notices, ...wrong]);
  if (isOther || isNews || isOtherShut || changed.size > 0 || note(db, 'notices') !== notices) newVersion(db, changed);
  setNote(db, 'notices', notices);
  return versionOf(db);
}
