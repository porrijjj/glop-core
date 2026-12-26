import { type Standing, standingOf } from '#backend/cache/made/standing.ts';
import type { Now } from '#backend/cache/now.ts';
import { Refused } from '#backend/cache/refused.ts';
import { fileAt } from '#backend/cache/stored.ts';
import { type CurrentAsset, currentAsset } from '#backend/files/current.ts';
import { keyOf, withMissing } from '#backend/rules/plan.ts';
import type { AssetType } from '#backend/rules/shapes.ts';
import { assetCalled } from './changeable.ts';
import { type ExtensionHere, extensionFor } from './checked.ts';
import { nameOf } from './signed.ts';

type SavedAsset = ReturnType<typeof assetCalled>;
type Step = CurrentAsset['asset']['steps'][number];
type Looks = Parameters<typeof standingOf>[2]['look'];

/** An asset that somebody goes on with. */
export interface AssetHere extends CurrentAsset {
  readonly saved: SavedAsset;
  readonly here: ExtensionHere;
  readonly type: AssetType;
  /** What is known about a file of the project. */
  readonly look: Looks;
  /** Where its steps stand. None while it breaks a rule. */
  readonly stands: NonNullable<Standing['now']>['steps'] | undefined;
  /** What is wrong with it. */
  readonly problems: readonly string[];
}

interface Current extends Pick<AssetHere, 'saved' | 'here'> {
  /** None when its extension has no such type. */
  readonly type: AssetType | undefined;
  readonly current: CurrentAsset;
}

function currentIn(now: Now, name: string): Current {
  const saved = assetCalled(now, name);
  const here = extensionFor(now, saved);
  const type = here.types.get(saved.text.type);
  return { saved, here, type, current: currentAsset(type, saved, now.setup.team) };
}

/** The asset with this name, unless somebody canceled it. */
export function assetGoingOn(now: Now, name: string): Current {
  const found = currentIn(now, name);
  const { saved, current } = found;
  const { canceled } = current.asset;
  if (canceled) {
    const { who, why } = canceled;
    const by = nameOf(now, who.by);
    throw new Refused(
      `${saved.text.name} was canceled by ${by}: ${why}\nRun glop resume first to continue working on it`,
    );
  }
  return found;
}

/** The asset with this name, unless nobody can go on with its steps now. */
export const assetHere = (now: Now, name: string): AssetHere => withSteps(now, assetGoingOn(now, name));

/** The same for one that somebody only takes something from, so it can also be canceled. */
export const assetThere = (now: Now, name: string): AssetHere => withSteps(now, currentIn(now, name));

function withSteps(now: Now, { saved, here, type, current }: Current): AssetHere {
  const look = (file: string) => fileAt(now.db, file)?.found;
  const { now: standing, problems } = standingOf(saved, { ...here, setup: now.setup }, { look });
  if (!type || !current.today)
    throw new Refused(`${saved.text.name} has no plan. Fix this first: ${problems.join('\n')}`);
  return { ...current, saved, here, type, look, stands: standing?.steps, problems };
}

/** Its steps by their keys, also those without a line of their own yet. */
export const planned = ({ type, asset }: AssetHere): Map<string, Step> =>
  new Map(withMissing(type, asset).steps.map((step) => [keyOf(step), step]));

/** What people call a step, such as "Base, Bake". */
export function titleOf({ here, asset }: Pick<AssetHere, 'here' | 'asset'>, { stage, part }: Step): string {
  const names = [asset.parts?.find(({ id }) => id === part), here.extension.stages.find(({ id }) => id === stage)];
  return names.flatMap((one) => one?.name ?? []).join(', ');
}
