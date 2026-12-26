/** The way in for a terminal, such as `glop find lantern --status "In review"`. It is made from the list of calls and decides nothing. */
import { hereWith } from '#backend/calls/around.ts';
import { refusalIn, Refused } from '#backend/calls/refusal.ts';
import { HELP, helpOn, itself } from './command/itself.ts';
import { Mistyped } from './command/mistyped.ts';
import { answered } from './answered.ts';
import { callNamed } from './named.ts';
import { given } from './command/given.ts';
import { ownNamed } from './command/own.ts';
import { worded } from './command/worded.ts';

type Finds = Parameters<typeof hereWith>[1];
type Terminal = Parameters<typeof given>[3];

async function answerFor(argv: readonly string[], terminal: Terminal, finds: Finds): Promise<string | number> {
  const [first = 'help', ...rest] = argv;
  const about = itself(first, rest[0], terminal.commit);
  if (about !== undefined) return about;
  const own = ownNamed(first);
  if (own && 'passes' in own)
    return rest[0] === undefined || HELP.has(rest[0]) ? helpOn(first) : own.passes(rest, terminal);
  if (rest.some((one) => one !== 'help' && HELP.has(one))) return helpOn(first);
  if (own) return own.does({ ...given(first, own.call, rest, terminal), terminal, finds });
  const [name, call] = callNamed(first);
  const { around, ...asks } = given(name, call, rest, terminal);
  const here = hereWith(around, finds, terminal.home);
  try {
    return await answered(here, name, asks);
  } catch (error) {
    throw error instanceof Refused ? new Mistyped(worded(error, name, call)) : error;
  } finally {
    here.close();
  }
}

/** What to say, and how it ended, where 0 means that it went well. A program that was started has said its own answer. */
export async function command(argv: readonly string[], terminal: Terminal, finds: Finds) {
  try {
    const answer = await answerFor(argv, terminal, finds);
    return typeof answer === 'number'
      ? { isFine: answer === 0, code: answer, text: '' }
      : { isFine: true, code: 0, text: answer };
  } catch (error) {
    const why = error instanceof Mistyped ? error.message : refusalIn(error);
    if (why === undefined) throw error;
    return { isFine: false, code: 1, text: why };
  }
}
