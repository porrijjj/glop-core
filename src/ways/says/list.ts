/** What a command says for each answer. TypeScript refuses a call without one. */
import type { AnyCall, Given, InProject, Taken } from '#calls/call.ts';
import type { calls } from '#calls/list.ts';
import type { Around } from './around.ts';
import { commentText, describedText, recordText } from './changed.ts';
import { fileText } from './file.ts';
import { findText } from './find.ts';
import { addPartText, planText, removePartText, setPartText, unplanText } from './parts.ts';
import { choicesText, projectText, toolsText, validationText, youText } from './project.ts';
import { showText } from './show.ts';
import { assignText, handInText, liveText, resultText, reviewText } from './step.ts';

type All = typeof calls;

/** One line after another. */
type Text<Of extends AnyCall> = (
  answer: Given<Of['gives']>,
  around: Of extends InProject ? Around : undefined,
  takes: Taken<Of>,
) => readonly string[] | Promise<readonly string[]>;

/** Those without a text are no commands. */
export const says: { readonly [Name in keyof All]: Text<All[Name]> | null } = {
  projects: null, // a command only knows the one around it
  open: null, // `glop open` also opens the page
  init: ({ name }) => [`Initialized project ${name}. Project files are in glop/, and AGENTS.md points agents to glop`],
  people: null, // `glop you --as` says who there is
  faces: null, // only the page can show a picture
  you: youText,
  project: projectText,
  tools: toolsText,
  validation: validationText,
  find: findText,
  choices: choicesText,
  show: showText,
  file: fileText,
  add: describedText,
  set: describedText,
  move: recordText,
  resume: recordText,
  assign: assignText,
  fork: recordText,
  newId: recordText,
  addPart: addPartText,
  setPart: setPartText,
  removePart: removePartText,
  plan: planText,
  unplan: unplanText,
  live: liveText,
  handIn: handInText,
  result: resultText,
  review: reviewText,
  comment: commentText,
  reply: commentText,
  resolve: commentText,
  reopen: commentText,
  editComment: commentText,
  deleteComment: (answer, around) => commentText(answer, around, {}),
  drafts: null, // only the page has a place to write them
  keepDraft: null,
  watch: null, // the page needs it, and a command is over once it has answered
};
