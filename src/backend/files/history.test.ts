/** What a step comes to after what happened to it. */
import { expect, test } from 'vitest';
import { isMaker } from '#backend/rules/report.ts';
import type { Step } from '#backend/rules/shapes.ts';
import { type AssetEvent, assetEvent } from './events.ts';
import { History } from './history.ts';
import { commentsOf } from './now.ts';
import { saidNow } from './said.ts';

const [ANN, BO, CY] = [{ name: 'Ann' }, { name: 'Bo' }, { name: 'Cy' }];
const file = (path: string, letter: string) => ({ path, sha256: letter.repeat(64) });

type HandIn = Extract<AssetEvent, { what: 'handed in' }>;
const after = (...events: readonly AssetEvent[]) =>
  new History(events.map((event, n) => Object.assign({ id: String(n), at: new Date(n) }, event)));
const handIn = (step: string, who: typeof ANN, ...files: HandIn['files']): HandIn => ({
  what: 'handed in',
  who,
  step,
  files,
});
/** The same after the events with these numbers. */
const following = (event: AssetEvent, ...numbers: readonly number[]): AssetEvent =>
  event.what === 'handed in' ? { ...event, follows: numbers.map(String) } : event;
/** About the hand-in with this number. */
const found = (step: string, number: number, about: { file?: string; against?: string }): AssetEvent => ({
  what: 'validated',
  step,
  hand_in: String(number),
  validation: 'taste',
  outcome: 'pass',
  finding: 'Good.',
  ...(about.file !== undefined && { file: about.file }),
  ...(about.against !== undefined && { evidence: [{ ...file('photo.jpg', 'c'), against: about.against }] }),
});

const review = {
  what: 'reviewed',
  who: CY,
  step: 'bake',
  hand_in: '0',
  finding: 'Good.',
  user_type: 'person',
  verdict: 'approved',
} as const;
const reviewed = (...results: string[]): AssetEvent => ({ ...review, results });
/** The validations a review of two files covers after these events. */
const covers = (...events: readonly AssetEvent[]) => {
  const history = after(handIn('bake', ANN, file('left.txt', 'a'), file('right.txt', 'b')), ...events);
  return history.step('bake').report?.review?.validations;
};

test('what was found about a file follows its name, and its maker stays', () => {
  const history = after(
    handIn('bake', ANN, file('left.txt', 'a'), file('right.txt', 'b')),
    handIn('ice', ANN, file('ice.txt', 'd')),
    found('bake', 0, { file: 'left.txt' }),
    found('ice', 1, { against: 'left.txt' }),
    following(handIn('bake', BO, file('west.txt', 'a'), file('right.txt', 'b')), 0),
    found('bake', 0, { file: 'left.txt' }), // from a branch that didn't know the new name yet
  );
  const { maker, report } = history.step('bake');
  expect([maker, report?.results.map((one) => one.file)]).toEqual([{ by: 'Ann' }, ['west.txt']]);
  expect(history.step('ice').report?.results[0]?.evidence?.[0]?.against).toBe('west.txt');
});

test('two files that swap their names have to be looked at again', () => {
  const history = after(
    handIn('bake', ANN, file('left.txt', 'a'), file('right.txt', 'b')),
    found('bake', 0, { file: 'left.txt' }),
    following(handIn('bake', BO, file('left.txt', 'b'), file('right.txt', 'a')), 0),
  );
  expect(history.step('bake')).toEqual({ maker: { by: 'Bo' }, files: [file('left.txt', 'b'), file('right.txt', 'a')] });
});

const judged = (number: string, verdict: 'approved' | 'needs changes'): AssetEvent => ({
  ...review,
  hand_in: number,
  results: [],
  verdict,
});

test('files are only what a reviewer saw when every name goes with what it had then', () => {
  const [left, right] = [file('left.txt', 'a'), file('right.txt', 'b')];
  const swapped = [file('left.txt', 'b'), file('right.txt', 'a')];
  const [west, east] = [file('west.txt', 'a'), file('east.txt', 'b')];
  const verdictAfter = (...events: readonly AssetEvent[]) =>
    after(handIn('bake', ANN, left, right), ...events).step('bake').report?.review?.verdict;
  const renamed = following(handIn('bake', ANN, west, east), 0);
  expect(verdictAfter(judged('0', 'approved'), renamed)).toBe('approved');
  expect(verdictAfter(judged('0', 'approved'), renamed, following(handIn('bake', ANN, ...swapped), 2))).toBeUndefined();
  const again = [
    judged('0', 'needs changes'),
    following(handIn('bake', ANN, ...swapped), 0),
    judged('2', 'approved'),
    following(handIn('bake', ANN, west, east), 2),
    following(handIn('bake', ANN, left, right), 4),
  ];
  expect(verdictAfter(...again.slice(0, 4))).toBe('approved');
  expect(verdictAfter(...again)).toBe('needs changes');
});

test('what comes after a missing hand-in stands beside the last one that is there', () => {
  const [base, other] = [file('base.txt', 'a'), file('other.txt', 'b')];
  const events = [handIn('bake', ANN, base), following(handIn('bake', ANN, other), 0)];
  expect(after(...events, following(handIn('bake', ANN, base), 7)).problems('bake')).toHaveLength(1);
});

test('whoever took over a step last works on it, and who made its files stays', () => {
  const live: AssetEvent = { what: 'live', who: ANN, step: 'bake', files: [{ path: 'base.txt' }] };
  const given: AssetEvent = { what: 'assigned', who: CY, step: 'bake', to: BO };
  const unsigned: AssetEvent = { what: 'live', step: 'bake', files: [{ path: 'base.txt' }] };
  const made = handIn('bake', CY, file('base.txt', 'a'));
  const all = [
    [live, given],
    [given, live],
    [given, made],
    [made, given],
    [made, given, live],
    [made, unsigned],
  ];
  const now = all.map((events) => after(...events));
  expect(now.map((one) => one.assignee('bake')?.by)).toEqual(['Bo', 'Ann', 'Cy', 'Bo', 'Ann', 'Cy']);
  expect(now.map((one) => one.step('bake').maker?.by)).toEqual(['Bo', 'Ann', 'Cy', 'Cy', 'Cy', 'Cy']);
});

test('two hand-ins that follow the same one are named until somebody hands in again', () => {
  const [base, better] = [file('base.txt', 'a'), file('better.txt', 'b')];
  const renamed = file('bottom.txt', 'a');
  const events = [
    handIn('bake', ANN, base),
    following(handIn('bake', BO, better), 0),
    following(handIn('bake', CY, renamed), 0),
  ];
  const history = after(...events);
  expect(history.problems('bake')).toEqual([
    'bake: handed in on two branches, once with better.txt and once with bottom.txt, so hand in again with all that should stay',
  ]);
  expect(history.step('bake').maker).toEqual({ by: 'Ann' });
  const again = after(...events, following(handIn('bake', CY, better), 1, 2));
  expect([again.problems('bake'), again.step('bake').maker]).toEqual([[], { by: 'Bo' }]);
});

test('a review covers only what its reviewer saw, and nothing that is missing', () => {
  const [left, right] = [found('bake', 0, { file: 'left.txt' }), found('bake', 0, { file: 'right.txt' })];
  expect(covers(left, reviewed('1'))).toEqual(['taste']);
  expect(covers(left, right, reviewed('1'))).toEqual([]);
  expect(covers(left, reviewed('1'), right)).toEqual([]);
  expect(covers(reviewed('9'))).toEqual([]);
});

/** A review of the ice on the hand-in with this number. */
const iceOn = (bake: string) => ({ ...review, results: [], step: 'ice', hand_in: '1', built_on: { bake } });

test('a review counts as long as its step is built on the same', () => {
  const [base, other] = [handIn('bake', ANN, file('base.txt', 'a')), handIn('bake', ANN, file('base.txt', 'b'))];
  const today = {
    revisions: new Map([['ice', 'now']]),
    below: new Map([['ice', ['bake']]]),
    required: new Map(),
    isMaker: () => false,
  };
  /** The revision its report is about. The rules only take the one of today. */
  const about = (...more: readonly AssetEvent[]) =>
    after(base, handIn('ice', ANN, file('ice.txt', 'c')), iceOn('0'), ...more).step('ice', today).report?.revision;
  expect(about()).toBe('now');
  expect(about(following(handIn('bake', BO, file('bottom.txt', 'a')), 0))).toBe('now');
  expect(about(following(other, 0))).toBe('');
  expect(about(following(other, 0), following(base, 3))).toBe('now');
  expect(about(following(other, 0), following(other, 9))).toBe(''); // nobody has the one it names
});

test('the same files bring back what was said about them, also when the source they name has another name', () => {
  const drawing = file('drawing.svg', 'd');
  const [cake, attachments] = [{ ...file('cake.png', 'a'), sources: [{ path: 'drawing.svg' }] }, [drawing]];
  const events = [
    { ...handIn('bake', ANN, cake), attachments },
    reviewed(),
    following(handIn('bake', BO, file('cake.png', 'b')), 0),
  ];
  expect(after(...events).step('bake').report).toBeUndefined();
  const renamed = { ...cake, sources: [{ path: 'sketch.svg' }] };
  const again = { ...handIn('bake', BO, renamed), attachments: [{ ...drawing, path: 'sketch.svg' }] };
  const { maker, report } = after(...events, following(again, 2)).step('bake');
  expect([maker, report?.review?.verdict]).toEqual([{ by: 'Ann' }, 'approved']);
});

test('whoever asked for changes has the last word until a review follows theirs', () => {
  const asked: AssetEvent = { ...review, results: [], verdict: 'needs changes' };
  const verdictAfter = (...events: readonly AssetEvent[]) =>
    after(handIn('bake', ANN, file('base.txt', 'a')), asked, ...events).step('bake').report?.review?.verdict;
  expect(verdictAfter(reviewed())).toBe('needs changes');
  expect(verdictAfter({ ...review, results: [], follows: ['1'] })).toBe('approved');
});

const salty = {
  what: 'validated',
  step: 'bake',
  hand_in: '0',
  validation: 'taste',
  outcome: 'fail',
  finding: 'Too salty.',
} as const;

/** The outcomes that count after these events. */
const outcomes = (...events: readonly AssetEvent[]) => {
  const { report } = after(handIn('bake', ANN, file('base.txt', 'a')), ...events).step('bake');
  return report?.results.map((one) => one.outcome);
};

test('two people who find the same are answered by one result, whoever was first', () => {
  const better = (number: number) => ({ ...salty, outcome: 'pass', finding: 'Good.', follows: [`${number}`] }) as const;
  expect([outcomes(salty, salty, better(2)), outcomes(salty, better(1), salty)]).toEqual([['pass'], ['pass']]);
  expect(outcomes(salty, better(1), { ...salty, follows: ['2'] })).toEqual(['fail']); // found by somebody who knew of both
});

const today = {
  revisions: new Map(),
  below: new Map([['bake', []]]),
  required: new Map([['bake', ['taste']]]),
  isMaker: (made: Pick<Step, 'maker' | 'other_makers'>, name: string) => isMaker([], made, name),
};

/** The review that counts after these events. */
const counting = (...events: readonly AssetEvent[]) => after(...events).step('bake', today).report?.review;

test('an approval that saw less takes nothing from one that saw all, whichever came last', () => {
  const all = { ...review, who: BO };
  const [crust, less] = [{ ...salty, outcome: 'open', where: 'crust' } as const, reviewed('1')];
  const start = [handIn('bake', ANN, file('base.txt', 'a')), found('bake', 0, {})];
  const both = [
    counting(...start, less, crust, { ...all, results: ['1', '3'] }),
    counting(...start, crust, { ...all, results: ['1', '2'] }, less),
  ];
  expect(both.map((one) => [one?.who.by, one?.validations])).toEqual([
    ['Bo', ['taste']],
    ['Bo', ['taste']],
  ]);
});

const by = (who: typeof ANN) => handIn('bake', who, file('base.txt', 'a'));
/** Everybody who made the files after these events. */
const makers = (...events: readonly AssetEvent[]) => {
  const { maker, other_makers: others = [] } = after(...events).step('bake');
  return [maker, ...others].map((one) => one?.by);
};

test('whoever hands in the same without knowing of it made it too, whichever came first', () => {
  expect([makers(by(ANN), by(BO)), makers(by(BO), by(ANN))]).toEqual([
    ['Ann', 'Bo'],
    ['Bo', 'Ann'],
  ]);
  expect(makers(by(ANN), following(by(CY), 0))).toEqual(['Ann']); // Cy knew of it
  const own: AssetEvent = { ...review, results: [], who: { name: 'ANN' }, verdict: 'needs changes' };
  const both = [by(BO), by(ANN)];
  const reviews = [counting(...both, own, reviewed()), counting(...both, reviewed(), own)];
  expect(reviews.map((one) => one?.who.by)).toEqual(['Cy', 'Cy']);
});

const allowed = (path: string) => assetEvent.says.safeParse(handIn('bake', ANN, file(path, 'a'))).success;

test('a name that some system has no file for is refused', () => {
  const names = [
    'con.txt',
    'art/Aux',
    'nul .png',
    './a.png',
    'a//b.png',
    'a/',
    'a/./b.png',
    'a?.png',
    'a.',
    'b /a.png',
  ];
  expect(names.filter(allowed)).toEqual([]);
  expect(['.hidden/a.png', 'console.png', 'com10.txt', 'a b/c d.png', 'Größe (2).png'].filter(allowed)).toHaveLength(5);
});

test('a comment keeps a spot that only the type of its file understands', () => {
  const seen = { step: 'ideas', path: 'level.json', sha256: 'a'.repeat(64), spot: { tile: [3, 4] } };
  const event = assetEvent.says.parse({ what: 'commented', text: 'Too steep.', file: seen });
  const events = saidNow([Object.assign({ id: '1', at: new Date(0), order: new Date(0) }, event)]);
  expect(commentsOf({ events })[0]?.file).toEqual(seen);
});
