/** Compares what a converted record says now with what the old files said. */
import { isDeepStrictEqual } from 'node:util';
import { assetFrom } from '#backend/answers/old-areas.ts';
import { oldContentOf, oldRevisions } from '#backend/answers/old-revisions.ts';
import { currentAsset } from '#backend/files/current.ts';
import { taskNow } from '#backend/files/now.ts';
import type { SavedAsset, SavedTask } from '#backend/files/read.ts';
import { keyOf as stepKey } from '#backend/rules/plan.ts';
import { contentOf } from '#backend/rules/revision.ts';
import { assetId, type People, renamed, taskId } from './names.ts';
import type { OldRecordOfAsset, OldStep, OldTask } from './old.ts';

type Row = Readonly<Record<string, unknown>>;
type Asset = ReturnType<typeof assetFrom>;
type AssetType = Parameters<typeof oldRevisions>[0];

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Without empty lists, and without the times, which only move by a few milliseconds to say what came first. */
function bare(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(bare);
  if (!isRow(value)) return value;
  const rows = Object.entries(value).filter(
    ([key, one]) =>
      key !== 'at' && !(Array.isArray(one) && one.length === 0) && !(isRow(one) && Object.keys(one).length === 0),
  );
  return Object.fromEntries(rows.map(([key, one]) => [key, bare(one)]));
}

const byText = <Of>(rows: readonly Of[] | undefined, text: (row: Of) => unknown) =>
  (rows ?? []).toSorted((a, b) => (JSON.stringify(text(a)) < JSON.stringify(text(b)) ? -1 : 1));

const isInfo = (value: unknown): value is Readonly<Record<string, string>> =>
  isRow(value) && Object.values(value).every((one) => typeof one === 'string');

/** With the people and what is known about an event by the names of this version. */
const named = (people: People, value: unknown): unknown => {
  if (Array.isArray(value)) return value.map((one) => named(people, one));
  if (!isRow(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, one]) => {
      if (key === 'by' && typeof one === 'string') return [key, people.called(one)];
      return [key, key === 'info' && isInfo(one) ? renamed(one) : named(people, one)];
    }),
  );
};

type Report = NonNullable<OldStep['report']>;

const saidIn = ({ results, review }: Pick<Report, 'results' | 'review'>) => ({
  results: byText(results, (one) => [one.validation, one.file, one.where]),
  review: review && { ...review, validations: review.validations.toSorted() },
});

/** Both versions work out a fingerprint in their own way, so what is compared is whether it is that of today. */
interface Print {
  readonly revisions: ReadonlyMap<string, string>;
  readonly holds: (step: OldStep) => string;
}

const asset = (one: Asset, { revisions, holds }: Print) =>
  bare({
    ...one,
    parts: byText(one.parts, (part) => part.id),
    fork: one.fork && {
      ...one.fork,
      inherited: Object.entries(one.fork.inherited).map(([key, content]) => {
        const step = one.steps.find((other) => stepKey(other) === key);
        return [key, step !== undefined && holds(step) === content];
      }),
    },
    steps: byText(
      one.steps.map((step) => ({
        ...step,
        live: step.live?.map((file) => (typeof file === 'string' ? { path: file } : file)),
        report: step.report && {
          ...saidIn(step.report),
          isNow: step.report.revision === revisions.get(stepKey(step)),
        },
      })),
      (step) => [step.part ?? null, step.stage],
    ),
  });

/** Without the results that their reviewer didn't see, which the old version kept beside them. */
const reviews = (rows: readonly { readonly step: string; readonly report: Pick<Report, 'results' | 'review'> }[]) =>
  byText(
    rows.map(({ step, report: { results, review } }) =>
      bare({
        step,
        ...saidIn({
          results: review ? results.filter((one) => review.validations.includes(one.validation)) : [],
          ...(review && { review }),
        }),
      }),
    ),
    (row) => row,
  );

const keyOf = ({ part, stage }: Row) => (typeof part === 'string' ? `${part}.${String(stage)}` : String(stage));

/** The fields that say something else now, or none. For steps it is which of them. */
function differing(before: unknown, after: unknown): string[] {
  if (!isRow(before) || !isRow(after)) return isDeepStrictEqual(before, after) ? [] : ['everything'];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => !isDeepStrictEqual(before[key], after[key]))
    .flatMap((key) => (key === 'steps' ? stepsDiffering(before[key], after[key]) : [key]));
}

function stepsDiffering(before: unknown, after: unknown): string[] {
  const [old, now] = [before, after].map((rows) => (Array.isArray(rows) ? rows.filter(isRow) : []));
  const keys = new Set([...(old ?? []), ...(now ?? [])].map(keyOf));
  const at = (rows: readonly Row[] | undefined, key: string) => rows?.find((row) => keyOf(row) === key);
  return [...keys].filter((key) => !isDeepStrictEqual(at(old, key), at(now, key))).map((key) => `step ${key}`);
}

/** Correcting the file may not help, so it says so. */
const unforeseen = (fields: readonly string[]): string[] =>
  fields.length === 0
    ? []
    : [
        `${fields.join(', ')} would say something else, and the conversion doesn't know why. It has to learn this first`,
      ];

/** `null` and a missing field are the same to JSON. */
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

export function assetDiffers(
  { said: before, reviews: earlier }: OldRecordOfAsset,
  type: AssetType,
  saved: SavedAsset,
  people: People,
): string[] {
  const { asset: found, today, history } = currentAsset(type, saved, []);
  const { fork } = before;
  const expected = assetFrom({
    ...before,
    id: saved.id,
    ...(fork && { fork: { ...fork, origin: { ...fork.origin, id: assetId(`${before.area}.${fork.origin.id}`) } } }),
  });
  const old = asset(expected, { revisions: oldRevisions(type, before), holds: oldContentOf });
  const now = asset(found, { revisions: today?.revisions ?? new Map(), holds: contentOf });
  const fields = differing(plain(named(people, old)), plain(now));
  const kept = isDeepStrictEqual(
    plain(reviews(named(people, earlier) as typeof earlier)),
    plain(reviews(history.earlierReviews(today))),
  );
  return unforeseen(kept ? fields : [...fields, 'reviews']);
}

/** Its files have moved, so only how many there are is compared. */
export function taskDiffers(before: OldTask, saved: SavedTask, people: People): string[] {
  const { assets: _, epic, assignee, mentions, files, requested_by: asker, ...rest } = before;
  const now = taskNow(saved);
  const found = differing(
    plain(
      bare({
        ...rest,
        requested_by: people.called(asker),
        ...(epic !== undefined && { epic: taskId(epic) }),
        ...(assignee !== undefined && { assignee: people.called(assignee) }),
        mentions: mentions?.map(assetId),
        files: files?.length ?? 0,
      }),
    ),
    plain(bare(now && { ...now, files: now.files?.length ?? 0 })),
  );
  return unforeseen(found);
}
