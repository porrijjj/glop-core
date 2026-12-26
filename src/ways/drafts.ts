/** Takes what was written last in a page that closes, because its WebSocket ends before that is sent. */
import type { IncomingMessage } from 'node:http';
import type { Here } from '#backend/calls/here.ts';
import { doing } from '#backend/calls/list.ts';
import { refusalIn } from '#backend/calls/refusal.ts';
import { keepDraft, together } from '#calls/comments.ts';
import { bodyOf } from './body.ts';

/** No browser sends more for a page that is gone. */
const MOST = 65_536;

export async function takeDraft(here: Here, request: IncomingMessage): Promise<boolean> {
  try {
    const { data } = keepDraft.takes.safeParse(JSON.parse(String(await bodyOf(request, MOST))));
    if (!data) return false;
    const { now, isOther } = await doing('keepDraft')(here, data);
    // Nobody is left to put both together
    if (data.draft && now && isOther) {
      const draft = { ...data.draft, text: together(data.draft.text, now.text) };
      await doing('keepDraft')(here, { ...data, draft, was: now.from });
    }
    return true;
  } catch (error) {
    if (error instanceof SyntaxError || refusalIn(error) !== undefined) return false;
    throw error;
  }
}
