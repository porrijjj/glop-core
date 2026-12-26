/** The one list of what glop can do. Every way in is made from it and adds nothing. */
import { choices } from './choices.ts';
import { comment, deleteComment, drafts, editComment, keepDraft, reopen, reply, resolve } from './comments.ts';
import { file } from './file.ts';
import { find } from './find.ts';
import { addPart, plan, removePart, setPart, unplan } from './parts.ts';
import { project, tools, validation } from './project.ts';
import { faces, init, open, people, projects, watch, you } from './projects.ts';
import { add, assign, fork, move, newId, resume, set } from './records.ts';
import { show } from './show.ts';
import { handIn, live, result, review } from './steps.ts';

export const calls = {
  projects,
  open,
  init,
  people,
  faces,
  you,
  project,
  tools,
  validation,
  find,
  choices,
  show,
  file,
  add,
  set,
  move,
  resume,
  assign,
  fork,
  newId,
  addPart,
  setPart,
  removePart,
  plan,
  unplan,
  live,
  handIn,
  result,
  review,
  comment,
  reply,
  resolve,
  reopen,
  editComment,
  deleteComment,
  drafts,
  keepDraft,
  watch,
};
