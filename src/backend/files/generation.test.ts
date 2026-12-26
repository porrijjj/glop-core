import { expect, test } from 'vitest';
import * as events from './events.ts';
import * as formats from './formats.ts';
import { GENERATION } from './generation.ts';

test('the generation rises with the format of every kind of file', () => {
  const kinds = Object.values({ ...formats, ...events }).filter((one) => 'number' in one);
  const raised = kinds.reduce((sum, { number }) => sum + number - 1, 0);
  expect(kinds.length).toBeGreaterThan(9);
  expect(GENERATION).toBeGreaterThan(raised);
});
