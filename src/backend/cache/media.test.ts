import { symlinkSync } from 'node:fs';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { fingerprint, newId } from '#backend/files/ids.ts';
import { eventAt } from '#backend/files/places.ts';
import { fill, HASH, newProject, put, remove, taskNamed } from '#backend/files/sample.ts';
import type { Now } from './now.ts';
import { Project } from './project.ts';
import { INSTALLED } from './sample-extension.ts';
import { RandomProject } from './sample.ts';
import { fileAt, listing } from './stored.ts';

let root: string;
let open: Project;
beforeEach(() => {
  ({ root } = new RandomProject(1));
  open = new Project('bakery', root, INSTALLED);
  open.look();
});
afterEach(() => {
  open.close();
  remove(root);
});

const assets = ({ db }: Now) => db.all<[string]>("select row from items where type = 'asset'").join();
const folders = ({ db }: Now) => db.all<[string]>("select row->>'place' from items where type = 'asset'").flat();

test('a comment names no file outside the project', () => {
  const [place = ''] = open.ask(folders);
  const file = { step: 'pack', path: '../secret/a.txt', sha256: HASH };
  put(root, eventAt(place, new Date(), newId()), JSON.stringify({ format: 1, what: 'commented', text: 'Look', file }));
  open.look();
  expect(open.ask(assets)).toContain('file.path');
});

test('a large text is read in pieces, and what Git would make of its lines is known too', () => {
  const lines = `${'a'.repeat((1 << 20) - 1)}\r\n`.repeat(17); // the first piece ends between both letters
  const text = { ...taskNamed('Whisk'), files: [{ path: 'files/a.txt' }] };
  const { place } = fill(root, (all) => all.record('tasks', text, { what: 'created', to: 'to-do' }));
  put(root, `${place}/files/a.txt`, lines);
  put(root, 'other.txt', lines.replaceAll('\r', ''));
  const [now, other] = [`${place}/files/a.txt`, 'other.txt'].map((one) => fingerprint(`${root}/${one}`));
  open.look();
  const found = open.ask(({ db }) => fileAt(db, `${place}/files/a.txt`)?.found);
  expect(found).toEqual({ sha256: now, lineEndings: [other, now] });
});

test('a link that leads out of the project shows nothing of what is there', () => {
  const outside = newProject();
  put(outside, 'a.txt', 'secret');
  const text = { ...taskNamed('Whisk'), files: [{ path: 'files/a.txt' }] };
  const { place } = fill(root, (all) => all.record('tasks', text, { what: 'created', to: 'to-do' }));
  symlinkSync(outside, `${root}/${place}/files`, 'junction');
  open.look();
  const path = `${place}/files/a.txt`;
  expect(open.ask(({ db }) => [listing(db, path).length, fileAt(db, path)])).toEqual([1, undefined]);
  remove(outside);
});
