import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { afterAll, beforeAll, expect, onTestFinished, test, vi } from 'vitest';
import { WebSocket } from 'ws';
import { knownOn } from '#backend/calls/at-home.ts';
import { bakery, extensionAt, INSTALLED, newProject, remove } from '#backend/calls/sample.ts';
import { askAt, cookieFrom } from './sample.ts';
import { serve } from './server.ts';

const EGGS = 'Buy eggs lantern-0';
const LANTERN = 'Lantern lantern-0';
const SECRET = 'a'.repeat(43);
/** Where the extension is on this computer. */
const cakes = mkdtempSync(join(tmpdir(), 'cakes-'));
const listed = ['files/good.txt', 'files/gone.txt', 'files/page.html', 'files/run.js'];
const { here, asking, end } = bakery(() => ({ ...INSTALLED(), extensions: [extensionAt(cakes, listed)] }));
const drawing = Buffer.from('<svg><script>alert(1)</script></svg>');
const glop = await serve(here, {
  page: { send: (_, response) => response.end('The page') },
  secret: SECRET,
  find: (link) => Promise.resolve({ title: `About ${link}`, picture: drawing }),
});
const HOST = `127.0.0.1:${glop.port}`;
const own: { cookie?: string } = {};
let file = '';

const get = (path: string, headers: object = {}, content?: Buffer) =>
  askAt(glop.port, path, { method: content ? 'PUT' : 'GET', headers: { ...own, ...headers }, content });

/** Asks something the way the page does, and gives what comes back first. */
async function ask(question: object, headers: object = {}): Promise<unknown> {
  const socket = new WebSocket(`ws://${HOST}/calls`, {
    headers: { origin: `http://${HOST}`, ...own, ...headers },
  });
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  socket
    .on('open', () => {
      socket.send(JSON.stringify({ id: 1, ...question }));
    })
    .on('message', (data: Buffer) => {
      resolve(data.toString());
    })
    .on('error', reject);
  try {
    return JSON.parse(await promise);
  } finally {
    socket.terminate();
  }
}

/** A folder that is no project yet. */
const empty = newProject();
const change = (path: string, project: string) => ask({ method: 'mutation', params: { path, input: { project } } });

const key = new URL(glop.open('/?project=bakery'));
beforeAll(async () => {
  mkdirSync(join(cakes, 'files'));
  for (const name of ['good.txt', 'page.html', 'run.js', 'other.txt']) writeFileSync(join(cakes, 'files', name), name);
  own.cookie = await cookieFrom(key.href);
  const { comment } = await asking.comment({ name: LANTERN, by: 'Ann', files: ['art/lantern-0/top.txt'] });
  file = comment.files?.[0]?.url ?? '';
});
afterAll(() => {
  glop.end();
  end();
  remove(empty);
  rmSync(cakes, { recursive: true, force: true });
});

test('a key lets in one browser, once', async () => {
  expect(await get('/')).toMatchObject({ code: 200, text: 'The page' });
  expect(await get(key.pathname + key.search, { cookie: '' })).toMatchObject({ code: 403 });
});

test.each([
  ['nobody who has no key', { cookie: '' }],
  ['no cookie that is as long but not the same', { cookie: `glop-${glop.port}=${SECRET.slice(1)}é` }],
  ['no website under a name of its own', { host: `site.example:${glop.port}` }],
  ['no website that sends something here', { origin: 'https://site.example' }],
  ['no page of another program on this computer', { 'sec-fetch-site': 'same-site' }],
])('%s gets anything', async (_, headers) => {
  expect(await get('/', headers)).toMatchObject({ code: 403 });
  expect(await get(file, headers)).toMatchObject({ code: 403 });
  await expect(ask({ method: 'query', params: { path: 'projects', input: {} } }, headers)).rejects.toThrow('403');
});

test('a WebSocket has to say from which page it is', async () => {
  await expect(ask({ method: 'query', params: { path: 'projects', input: {} } }, { origin: [] })).rejects.toThrow(
    '403',
  );
});

test('the page asks, changes and watches', async () => {
  const input = { project: 'bakery', name: EGGS };
  const shown = await ask({ method: 'query', params: { path: 'show', input } });
  const said = await ask({
    method: 'mutation',
    params: { path: 'comment', input: { ...input, by: 'Ann', text: 'Ten' } },
  });
  const watched = await ask({ method: 'subscription', params: { path: 'watch', input: {} } });
  expect(shown).toMatchObject({ result: { data: { row: { name: EGGS } } } });
  expect(said).toMatchObject({ result: { data: { comment: { text: 'Ten' } } } });
  expect(watched).toMatchObject({ result: { type: 'started' } });
});

test('nobody goes on looking for a page that was closed', async () => {
  await ask({ method: 'subscription', params: { path: 'watch', input: {} } });
  const looking = vi.spyOn(here, 'version');
  onTestFinished(() => looking.mockRestore());
  const again = async () => {
    looking.mockClear();
    await setTimeout(500);
    return looking.mock.calls.length;
  };
  await expect.poll(again, { timeout: 3000 }).toBe(0);
});

test.each([
  ['result', 'evidence'],
  ['review', 'evidence'],
  ['comment', 'files'],
  ['reply', 'files'],
  ['handIn', 'files'],
  ['live', 'files'],
])('only a command takes a file from anywhere on this computer, not a %s from here', async (path, field) => {
  const input = { project: 'bakery', name: LANTERN, [field]: ['C:/a.png', '/a.png'] };
  const refused = JSON.stringify(await ask({ method: 'mutation', params: { path, input } }));
  expect(refused.split('use a project-relative path')).toHaveLength(3);
});

test('a page opens or makes a project only in a folder that somebody chose', async () => {
  for (const path of ['open', 'init']) {
    expect(JSON.stringify(await change(path, empty))).toContain('Unknown project');
  }
  expect(readdirSync(empty)).toEqual([]);
  here.choose({ id: 'chosen', folder: empty });
  expect(await change('open', 'chosen')).toMatchObject({ result: { data: { project: null } } });
  const id = basename(empty);
  expect(await change('init', 'chosen')).toMatchObject({ result: { data: { project: id, name: id } } });
  expect(await change('open', 'chosen')).toMatchObject({ result: { data: { project: id } } });
  expect(knownOn(here.home).saved[0]).toMatchObject({ id });
});

test('what glop refuses says why, and nothing about its code', async () => {
  const refused = await ask({
    method: 'query',
    params: { path: 'show', input: { project: 'bakery', name: 'milkshake' } },
  });
  const data = { code: 'BAD_REQUEST', httpStatus: 400, path: 'show' };
  expect(refused).toMatchObject({ error: { message: 'No record matching milkshake', data } });
  expect(JSON.stringify(refused)).not.toContain('.ts');
});

test('a file comes whole or in pieces, and a browser can keep it', async () => {
  const whole = await get(file);
  const { headers } = whole;
  expect(headers).toMatchObject({ 'content-security-policy': 'sandbox', 'content-type': 'text/plain; charset=utf-8' });
  expect(headers['cache-control']).toContain('immutable');
  const piece = (range: string) => get(file, { range });
  expect(await piece('bytes=4-6')).toMatchObject({ code: 206, text: whole.text.slice(4, 7) });
  expect(await piece('bytes=-5')).toMatchObject({ code: 206, text: whole.text.slice(-5) });
  expect(await piece('bytes=9999-')).toMatchObject({ code: 416 });
  expect(await get(file, { 'if-none-match': headers.etag })).toMatchObject({ code: 304, text: '' });
});

test('a link gets the title and the picture of its page, once somebody has seen it', async () => {
  const [link, other] = ['https://lamps.example/a?b=c#d', 'https://lamps.example/other'];
  await asking.comment({ name: EGGS, by: 'Ann', files: [link] });
  const look = (to: string, headers?: object) =>
    get(`/websites/bakery?link=${encodeURIComponent(to)}`, { origin: `http://${HOST}`, ...headers }, Buffer.alloc(0));
  expect(await look(other)).toMatchObject({ code: 400 }); // no record links there
  expect(await look(link, { origin: 'https://site.example' })).toMatchObject({ code: 403 });
  const cover = async () => (await asking.show({ name: EGGS })).row.cover;
  expect(await cover()).toMatchObject({ unseen: true, name: 'lamps.example/a?b=c#d' });
  expect(await look(link)).toMatchObject({ code: 204 });
  await expect.poll(cover).toMatchObject({ name: `About ${link}`, link });
  const { code, headers, text } = await get(String((await cover())?.preview));
  expect({ code, text }).toEqual({ code: 200, text: drawing.toString() });
  expect(headers).toMatchObject({ 'content-security-policy': 'sandbox', 'content-type': 'image/svg+xml' });
});

test.each([
  ['nobody lists', '/files/bakery/glop/project.json'],
  ['of the cache', '/files/bakery/.glop/cache.db'],
  ['outside of the project', '/files/bakery/..%2F..%2Fa.txt'],
  ['at an address that nobody can read', '/files/bakery/%zz'],
  ['of a project nobody opened', '/files/other/art/lantern-0/top.txt'],
  ['that has changed since', `/files/bakery/art/lantern-0/top.txt?v=${'1'.repeat(64)}`],
])('there is no file %s', async (_, path) => {
  expect(await get(path)).toMatchObject({ code: 404 });
});

const taste = () => asking.show({ name: 'cakes.validations/taste' });
test('what a validation of an extension lists can be seen, and never runs in the page', async () => {
  const { row, files: [good, gone, ...others] = [] } = await taste();
  expect(row.cover?.url).toBe(good?.url);
  expect(good).toMatchObject({ full: `${cakes.replaceAll('\\', '/')}/files/good.txt`, type: 'cakes/recipe' });
  expect(gone).toMatchObject({ state: 'missing' });
  expect(others.map(({ url }) => url)).toEqual([undefined, undefined]);
  expect(await get(String(good?.url))).toMatchObject({ code: 200, text: 'good.txt' });
  for (const name of ['page.html', 'run.js', 'other.txt', '..%2Fextension.json'])
    expect(await get(`/extensions/cakes/files/${name}`)).toMatchObject({ code: 404 });
  expect(await get('/files/bakery/.glop/extensions/cakes/files/good.txt')).toMatchObject({ code: 404 });

  writeFileSync(join(cakes, 'files/good.txt'), 'better');
  expect(await get(String(good?.url))).toMatchObject({ code: 404 }); // nothing newer passes for it
  const { files: [better] = [] } = await taste();
  expect(await get(String(better?.url))).toMatchObject({ code: 200, text: 'better' });
});

test('a small picture that the page drew stays, but only one of a file that is listed', async () => {
  const mark = file.replace(/.*v=/u, '');
  const path = `/previews/bakery/${mark}.webp`;
  const picture = Buffer.from('RIFF\u0004\0\0\0WEBP');
  const origin = { origin: `http://${HOST}` };
  expect(await get(path)).toMatchObject({ code: 404 });
  expect(await get(path, {}, picture)).toMatchObject({ code: 405 });
  expect(await get(path, { ...origin, cookie: '' }, picture)).toMatchObject({ code: 403 });
  expect(await get(path, origin, Buffer.from('<svg/>'))).toMatchObject({ code: 400 });
  expect(await get(path.replace(mark, '1'.repeat(64)), origin, picture)).toMatchObject({ code: 400 });
  expect(await get(path, origin, picture)).toMatchObject({ code: 204 });
  expect(await get(path)).toMatchObject({ code: 200, text: picture.toString() });
  const { file: shown } = await asking.file({ path: 'art/lantern-0/top.txt' });
  expect(shown.preview).toBe(path);
});
