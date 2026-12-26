/** Converts what all records of a project share. */
import { ATTRIBUTES, keepingLineEndings } from '#backend/files/attributes.ts';
import * as formats from '#backend/files/formats.ts';
import { writtenApart } from '#backend/files/json.ts';
import * as places from '#backend/files/places.ts';
import { GENERATION } from '#backend/files/generation.ts';
import { careful } from './careful.ts';
import { faceOf } from '#backend/rules/team.ts';
import { userColor } from '#calls/shapes/records.ts';
import { type People, userId } from './names.ts';
import type { OldProject } from './old.ts';

export interface New {
  /** The text of every new file. */
  readonly files: Map<string, string>;
  /** Where a file of a task is copied from. */
  readonly copies: Map<string, string>;
  /** What somebody has to correct before anything is converted. */
  readonly problems: string[];
  /** What the new files can't say any more. */
  readonly notices: string[];
}

const NO_GROUP = 'tags';
function addTags(tags: NonNullable<OldProject['tags']>, { files, problems }: New): void {
  const { tags: all, tag_groups: groups = [] } = tags;
  if (groups.some((group) => group.id === NO_GROUP))
    problems.push(`tags.json: a tag group can't have the ID ${NO_GROUP}, so give it another`);
  const rows = (group?: string) =>
    all.filter((tag) => tag.group === group).map(({ id, name, about }) => ({ id, name, about }));
  const add = (id: string, group: formats.TagGroup) =>
    files.set(places.tagGroupAt(id), writtenApart(formats.tagGroup, group));
  if (rows().length > 0)
    add(NO_GROUP, { name: 'Tags', about: null, icon: null, several: true, tags: rows(), deleted: false });
  for (const { id, name, about, icon = null, several = false } of groups)
    add(id, { name, about, icon, several, tags: rows(id), deleted: false });
}

export function addLists({ name, team, tags, shared, assets }: OldProject, people: People, made: New): void {
  const { files, problems } = made;
  const areas = [...new Set(Array.from(assets.values(), ({ said }) => said.area))].toSorted();
  const extensions = areas.map((id) => ({ id, version: '0.0.0' }));
  // Before, each was for every epic and task
  const properties = (shared.properties ?? []).map((one) =>
    Object.assign({}, one, { types: ['epic', 'task'] }),
  ) as formats.Properties['properties'];
  files.set(`${places.HOME}/${ATTRIBUTES}`, keepingLineEndings('the project'));
  careful('tasks.json', problems, () => {
    files.set(places.STATUSES, writtenApart(formats.statuses, { statuses: [...shared.statuses] }));
    files.set(places.PROPERTIES, writtenApart(formats.properties, { properties }));
  });
  careful('dashboard.json', problems, () => {
    files.set(places.PROJECT, writtenApart(formats.project, { generation: GENERATION, name, extensions }));
  });
  careful('team.json', problems, () => {
    for (const one of team) {
      const { id, name: called, type, about, manager } = one;
      const color = userColor.parse(faceOf(one).color); // it comes from the ID, which is another from now on
      const reportsTo = manager === undefined ? null : people.called(manager);
      const user = { name: called, type, about, manager: reportsTo, color, deleted: false };
      files.set(places.newUser(called, userId(id)), writtenApart(formats.user, user));
    }
  });
  careful('tags.json', problems, () => {
    if (tags) addTags(tags, made);
  });
}
