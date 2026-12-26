/** What the plan, the asset type and the team say about the steps of an asset. */
import { Invalid } from '#backend/rules/invalid.ts';
import { keyOf, planOf } from '#backend/rules/plan.ts';
import { isMaker } from '#backend/rules/report.ts';
import { belowOf, revisionsOf } from '#backend/rules/revision.ts';
import type { Asset, AssetType } from '#backend/rules/shapes.ts';
import type { User } from '#backend/rules/team.ts';
import { validationsFor } from '#backend/rules/validations.ts';
import type { Today } from './history.ts';

/** None while its steps make no plan. */
export function todayIn(type: AssetType, asset: Asset, team: readonly User[]): Today | undefined {
  try {
    const plan = planOf(type, asset);
    const required = asset.steps.map((step): [string, string[]] => {
      const validations = validationsFor(type, asset, step).filter((one) => one.required);
      return [keyOf(step), validations.map(({ id }) => id)];
    });
    return {
      revisions: revisionsOf(plan),
      below: belowOf(plan),
      required: new Map(required),
      isMaker: (made, name) => isMaker(team, made, name),
    };
  } catch (error) {
    if (error instanceof Invalid) return undefined;
    throw error;
  }
}
