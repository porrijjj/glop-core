// @vitest-environment happy-dom
import { expect, onTestFinished, test } from 'vitest';
import { recordId } from '#calls/shapes/ids.ts';
import { glopWith, project } from '#page/testing/glop.ts';
import { soon } from '#page/testing/soon.ts';
import { THEO } from '#page/testing/you.ts';
import { connect } from './connection.ts';

test('nothing is lost when two windows write in the same place while glop is away', async () => {
  const glop = await glopWith();
  onTestFinished(glop.close);
  const { calls, port, end } = await glop.start();
  const [one, other] = [calls, calls].map((address) => {
    const window = connect(address);
    onTestFinished(async () => {
      await window.close();
    });
    const unsent = window.unsentBy(recordId.parse(THEO), project);
    onTestFinished(unsent.listen(() => {}));
    return { write: (text: string) => unsent.change('here', { text }), text: () => unsent.get('here')?.text };
  });
  one?.write('Hang');
  await soon(() => expect(other?.text()).toBe('Hang'));
  end();
  one?.write('Hang it higher.');
  other?.write('Hang');
  other?.write('Hang it lower.');
  onTestFinished((await glop.start(port)).end);
  await soon(() => {
    expect(one?.text()).toBe(other?.text());
    expect(one?.text()?.split('\n\n').toSorted()).toEqual(['Hang it higher.', 'Hang it lower.']);
  });
  one?.write('Hang it.');
  await soon(() => expect(other?.text()).toBe('Hang it.'));
});
