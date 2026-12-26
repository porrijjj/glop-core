/** What can be known of a project whichever glop saved it, without looking at anything else in it. */
import { z } from 'zod';
import { whyOther } from './generation.ts';
import { textsIn } from './look.ts';
import { text } from './pieces.ts';
import { PROJECT } from './places.ts';
import { Problems } from './problems.ts';

const NAME = { says: z.looseObject({ name: text }) };
export const nameIn = (root: string): string | undefined => new Problems().read(NAME, textsIn(root), PROJECT)?.name;

/** Why this glop can't use it. */
export const whyOtherIn = (root: string): string | undefined => whyOther(() => textsIn(root).text(PROJECT));
