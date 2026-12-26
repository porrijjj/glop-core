import { join } from 'node:path';
import type { AssetEvent } from '#backend/files/events.ts';
import { currentAsset } from '#backend/files/current.ts';
import { fill } from '#backend/files/sample.ts';
import { History } from '#backend/files/history.ts';
import { onDisk, outline } from '#backend/files/look.ts';
import { readAsset, type SavedAsset } from '#backend/files/read.ts';
import { contentOf } from './content.ts';
import type { Random } from './random.ts';
import { SETUP } from './sample-extension.ts';

/** A file as somebody hands it in. */
export const fileIn = (folder: string, path: string) => ({ path, sha256: contentOf(join(folder, path)).sha256 });

function savedIn(root: string, id: string) {
  const files = onDisk(root);
  const found = outline(files).assets.get(id);
  const saved = found && readAsset(files, found).value;
  if (!saved) throw new Error(`${id} can't be read`);
  return saved;
}

/** What the next event of this kind takes the place of. */
export function following(root: string, id: string, what: 'handed in' | 'live', step: string) {
  const follows = new History(savedIn(root, id).events).last(what, step);
  return follows.length > 0 ? { follows } : {};
}

const typeOf = ({ text }: SavedAsset) => SETUP.extensionOf(text.type).types.get(text.type);

/** What a result or a review of the last hand-in of an asset has to name, and the results there are of it. */
function lastHandIn(root: string, id: string) {
  const saved = savedIn(root, id);
  const history = new History(saved.events);
  const last = saved.events.findLast((event) => event.what === 'handed in');
  const judged = last && history.judged(last.step, currentAsset(typeOf(saved), saved, SETUP.team, history).today);
  if (!judged) throw new Error(`${id} has nothing handed in`);
  return { ...judged, results: judged.results.map((one) => one.id) };
}

/** Says something about what was handed in last. Not every reviewer saw all results. */
export function judge(
  root: string,
  { id, place }: { readonly id: string; readonly place: string },
  random: Random,
): void {
  const { names, results: seen, reviews } = lastHandIn(root, id);
  let results = seen;
  const happened = (event: AssetEvent) => fill(root, (all) => all.happened('assets', place, event));
  const who = { name: 'Cy' }; // nobody reviews their own work
  const validate = () => {
    const outcome = random.one(['pass', 'fail', 'open'] as const);
    const follows = results.length > 0 && random.below(4) > 0 ? { follows: results } : {}; // or from another branch
    const said = { validation: 'taste', outcome, finding: 'Tried.' } as const;
    const result = happened({ what: 'validated', who, ...names, ...follows, ...said });
    if (random.below(4) > 0) results = 'follows' in follows ? [result] : [...results, result];
  };
  const review = () => {
    const reviewed = reviews.length > 0 && random.below(4) > 0 ? { follows: reviews } : {};
    const verdict = random.one(['approved', 'approved', 'needs changes'] as const);
    happened({ what: 'reviewed', who, ...names, verdict, finding: 'Seen.', user_type: 'person', results, ...reviewed });
  };
  for (const act of random.one([[], [validate], [validate, review], [validate, review], [review, validate]])) act();
}
