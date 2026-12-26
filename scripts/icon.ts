/** Draws the icon of glop for Windows, in every size that Windows shows it in. Its one source is `src/page/icon.svg`. */
import { join } from 'node:path';
import sharp from 'sharp';

const SOURCE = join(import.meta.dirname, '../src/page/icon.svg');
const SIZES = [16, 20, 24, 32, 40, 48, 64, 256];
/** How many bytes the head of the file and the row of one picture take. */
const [HEAD, ROW] = [6, 16];
const [IS_ICON, PLANES, BITS] = [1, 1, 32];

/** One file with a PNG for each size, each drawn by itself, since one that is made smaller from another gets blurred. */
export async function icon(): Promise<Buffer> {
  const pictures = await Promise.all(SIZES.map((size) => sharp(SOURCE).resize(size, size).png().toBuffer()));
  const head = Buffer.alloc(HEAD + ROW * SIZES.length);
  head.writeUInt16LE(IS_ICON, 2);
  head.writeUInt16LE(SIZES.length, 4);
  let at = head.length;
  for (const [n, size] of SIZES.entries()) {
    const row = HEAD + ROW * n;
    const { length = 0 } = pictures[n] ?? {};
    head.writeUInt8(size % 256, row); // where 0 stands for 256
    head.writeUInt8(size % 256, row + 1);
    head.writeUInt16LE(PLANES, row + 4);
    head.writeUInt16LE(BITS, row + 6);
    head.writeUInt32LE(length, row + 8);
    head.writeUInt32LE(at, row + 12);
    at += length;
  }
  return Buffer.concat([head, ...pictures]);
}
