/** An asset as it is now, each step with the report about the files it has. */
import { Invalid } from '#backend/rules/invalid.ts';
import { keyOf, planOf } from '#backend/rules/plan.ts';
import { belowOf, revisionsOf } from '#backend/rules/revision.ts';
import type { Asset, AssetType } from '#backend/rules/shapes.ts';
import { validationsFor } from '#backend/rules/validations.ts';
import { Ever } from './ever.ts';
import { type EarlierReview, History, type Today } from './history.ts';
import { assetNow } from './now.ts';
import type { SavedAsset } from './read.ts';

export interface CurrentAsset {
  readonly asset: Asset;
  /** None while its steps make no plan. Then each step has its last report. */
  readonly today: Today | undefined;
  readonly history: History;
  readonly ever: Ever;
}

/** `history` is what happened to it up to the moment somebody asks about. Without its type nobody knows its plan. */
export function assetAfter(
  type: AssetType | undefined,
  saved: SavedAsset,
  history: History,
): Pick<CurrentAsset, 'asset' | 'today'> {
  const today = type && todayIn(type, assetNow(saved, history));
  return { asset: assetNow(saved, history, today), today };
}

export function currentAsset(
  type: AssetType | undefined,
  saved: SavedAsset,
  history = new History(saved.events),
): CurrentAsset {
  return { ...assetAfter(type, saved, history), history, ever: new Ever(saved) };
}

/** Every review that isn't the one of its step, oldest first. */
export function earlierReviews(type: AssetType, saved: SavedAsset): readonly EarlierReview[] {
  const { history, today } = currentAsset(type, saved);
  return history.earlierReviews(today);
}

/** What two branches did to a step without knowing of each other. */
export const branchProblems = ({ steps }: Asset, history: History): string[] =>
  steps.flatMap((step) => history.problems(keyOf(step)));

function todayIn(type: AssetType, asset: Asset): Today | undefined {
  try {
    const plan = planOf(type, asset);
    const required = asset.steps.map((step): [string, string[]] => {
      const validations = validationsFor(type, asset, step).filter((one) => one.required);
      return [keyOf(step), validations.map(({ id }) => id)];
    });
    return { revisions: revisionsOf(plan), below: belowOf(plan), required: new Map(required) };
  } catch (error) {
    if (error instanceof Invalid) return undefined;
    throw error;
  }
}
