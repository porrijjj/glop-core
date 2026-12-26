import { expect, test } from 'vitest';
import { z } from 'zod';
import { written } from './json.ts';

test.each([
  [z.int().positive(), 0, 'use more than 0'],
  [z.number().min(0), -1, 'use 0 or more'],
  [z.int().max(9), 10, 'use 9 or less'],
  [z.int(), 1.5, 'use a whole number'],
])('a number that does not fit is told which would, as in %#', (says, value, why) => {
  expect(() => written<number>({ says }, value)).toThrow(why);
});
