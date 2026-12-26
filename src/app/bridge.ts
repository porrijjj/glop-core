import type { App } from '#calls/app.ts';

/** What the page asks the window with. */
export const CHOOSE = 'choose-folder';
export const SHOW = 'show-in-folder';
/** What the page says when it doesn't want to go. */
export const UNKEPT = 'unkept';
/** What the page says when its zoom may have changed. */
export const ZOOMED = 'zoomed';

/** What came of choosing a folder. It says itself why it can't, since Electron puts words of its own before an error. */
export type Answer = Awaited<ReturnType<App['chooseFolder']>> | { readonly why: string };
