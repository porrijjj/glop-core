/** For tests: who uses this computer. */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { MADE } from '#backend/files/places.ts';
import { beOn } from '#backend/files/you.ts';

/** Somebody on the team of the example. */
export const THEO = 'mnq2whrbbs';
export const beTheo = (home: string) => beOn(home, () => ({ id: THEO, name: 'Theo', color: 'teal' }));
export const beNobody = (home: string): void => rmSync(join(home, MADE, 'you.json'), { force: true });
