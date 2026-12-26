/** The text of a saved file, and back. */
import type { z } from 'zod';
import { inWords, reasons } from './reasons.ts';

/** What a kind of file has to say. */
export interface Format<Of> {
  /** How this glop reads it, which the file says first, as its `format`. None to read what a file says in any. */
  readonly number?: number;
  readonly says: z.ZodType<Of>;
}
/** One that says it. */
export const saved = <Of>(number: number, says: Of) => ({ number, says });

/** Nobody can use this file. The message says why, in a line for each reason. */
export class Unreadable extends Error {
  override name = 'Unreadable';
  /** Set when another glop saved it, or can have done so since it says no format. Then it can be fine, so nobody should delete it. */
  readonly format: 'other' | 'none' | undefined;

  constructor(message: string, { format, ...options }: ErrorOptions & { readonly format?: 'other' | 'none' } = {}) {
    super(message, options);
    this.format = format;
  }
}

const CONFLICT = /^(?:<{7}|={7}|>{7})(?: |$)/mu;

/** With its number first. */
function checked<Of>({ number, says }: Format<Of>, value: unknown): Of {
  const { data, error } = says.safeParse(value, { error: inWords });
  if (error) throw new Unreadable(reasons(error));
  return number === undefined ? data : Object.assign({ format: number }, data);
}

/** What a file says in any form. */
export function parsed(content: string): unknown {
  if (CONFLICT.test(content))
    throw new Unreadable('contains Git merge conflict markers; resolve the conflict and keep one side');
  try {
    return JSON.parse(content.replace(/^\u{FEFF}/u, ''));
  } catch {
    throw new Unreadable('not valid JSON');
  }
}

/** Takes the number off what a file says. Another one is refused before anybody looks at the rest, which then only seems to be wrong. */
export function withoutNumber(value: unknown, number: number): unknown {
  if (typeof value !== 'object' || value === null) return value;
  const { format, ...rest } = value as { readonly format?: unknown };
  if (format === number) return rest;
  if (format === undefined) throw new Unreadable(`missing format; expected format ${number}`, { format: 'none' });
  if (typeof format !== 'number' || !Number.isInteger(format)) throw new Unreadable('format must be a whole number');
  throw new Unreadable(
    format > number
      ? 'requires a newer version of glop; update glop'
      : 'uses an older format that this version of glop cannot read',
    { format: 'other' },
  );
}

/**
 * What a file says. A rule between two fields only goes to `broken`, because Git can put two changes that were right into one
 * file that breaks it. Nobody could correct that with glop if the file could not be read.
 */
export function read<Of>({ number, says }: Format<Of>, content: string, broken: (why: string) => void): Of {
  const said = parsed(content);
  const value = number === undefined ? said : withoutNumber(said, number);
  const { data, error } = says.safeParse(value, { error: inWords });
  if (!error) return data;
  if (error.issues.some((one) => one.code !== 'custom')) throw new Unreadable(reasons(error));
  broken(reasons(error));
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- every field has its form, and no format changes a value
  return value as Of;
}

/** Refuses what could not be read again, such as NaN, which JSON has no word for. */
export const written = <Of>(format: Format<Of>, value: Of): string =>
  `${JSON.stringify(checked(format, value), undefined, 2)}\n`;

/** The same with an empty line between two fields. Without it, Git can't merge a change of one with a change of the next. */
export function writtenApart<Of extends object>(format: Format<Of>, value: Of): string {
  const fields = Object.entries(checked(format, value)).map(([key, one]) =>
    `${JSON.stringify(key)}: ${JSON.stringify(one, undefined, 2)}`.replaceAll('\n', '\n  '),
  );
  return `{\n  ${fields.join(',\n\n  ')}\n}\n`;
}
