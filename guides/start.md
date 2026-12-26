# Working with glop

A project with a `glop` folder stores its epics, tasks, and assets there. Use the `glop` command for all of them, and never edit their files directly. The CLI catches errors and suggests how to fix them.

Edit only the project's settings files directly: its name in `project.json`, plus `statuses.json`, `properties.json`, `pages.json`, and `tags`. Run `glop project` afterward to list any problems.

Every file starts with a `format` number that tells glop how to read it. Keep it unchanged when editing existing files, and include it at the top of any new file, such as `glop/tags/season.json`:

```json
{
  "format": 1,
  "name": "Season", "about": null, "icon": null, "several": false,
  "tags": [{ "id": "winter", "name": "Winter", "about": "Only shown in winter." }],
  "deleted": false
}
```

## Getting started

1. Identify yourself by setting `GLOP_BY` to your name or passing `--by NAME` to commands that make changes. Agents also set `GLOP_INFO` with event details, such as `agent-model=NAME, agent-effort=NAME`.
2. Run `glop project` to view the project configuration, statuses, and properties.
3. Run `glop find` to list the work, and `glop show NAME` to see everything about one task or asset, including its open comments. Read those before you start.
4. Run `glop help COMMAND` for help on any command.

## Next guides

- **Make or change an asset:** `glop guide making`
- **Review an asset:** `glop guide reviewing`
- **Work on a specific asset type:** its extension's guide. The list below names the ones on this computer.

A task about anything else needs no other guide.

## Tasks

- Assign yourself with `glop assign` when you start, update the status with `glop move`, and unassign yourself when you stop.
- Keep a task's description about what is wanted. Do not turn it into a report. Put what you did or found in a comment.
- Use `glop add task` to track follow-up work, and specify who requested it.

## Comments

- Keep comments to a few sentences: what changed, what you decided, or what you need. Leave out what `glop show` already says.
- Attach a screenshot with `--files` when helpful.
- Reply with `glop reply`, and resolve a comment only after addressing it.
- Edit your own comment with `glop edit-comment`, or delete it with `glop delete-comment`.

## Writing extensions

Run `glop guide extending` to learn how to write an extension with your own asset types, validations, tools, or guide.
