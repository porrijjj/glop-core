# Writing an extension

An extension is a folder with an `extension.json` file. It can add asset types with their stages, tags, validations, and tools. It can also add file types, views, sections, properties and a guide, with or without asset types. Here a made-up `flags` extension grows step by step.

## Minimal extension

Make a folder `flags` outside any project, and put this in `flags/extension.json`:

```json
{
  "format": 1, "id": "flags", "name": "Flags", "version": "0.1.0",
  "about": "Make, change or review flags. Use it for every banner in a game.",
  "needs": [{ "id": "glop", "version": "0.0.0" }],
  "asset_types": [{
    "id": "banner", "name": "Banner", "about": "Hangs from a pole.", "stages": ["sketch", "cloth"],
    "approval": { "by": ["person", "agent"], "open_results": "block" }
  }],
  "stages": [
    { "id": "sketch", "name": "Sketch", "goal": "Settle the colors.", "done": "Every color is chosen.", "holds": "one" },
    { "id": "cloth", "name": "Cloth", "goal": "Make the final picture.", "done": "It can go into the game.", "holds": "one" }
  ]
}
```

- `about` tells agents when to use this extension. It is all they read before deciding.
- `needs` names the oldest glop version that can use it. Run `glop --version` to see yours.
- `approval` sets who can approve steps for this asset type. With `block`, nobody can approve while a result is open.

## Try it

Make a folder `harbor` beside `flags`, not inside it, and run these commands there:

```
glop init
glop install ../flags
glop add asset "Harbor banner" --asset-type banner --folder assets/harbor-banner
glop show "Harbor banner"
```

glop links directly to `flags`, so saved edits take effect immediately. Outside your extension, the asset type is called `flags/banner`, so another extension can have a `banner` too. Run `glop extensions` to list anything you have to fix, and `glop open` to see the project in your browser.

## Asset types, stages, tags and validations

An asset moves through the stages of its asset type in order. A stage `holds` either `one` main file or `several`. Tags say how assets of one type differ, and tags that answer one question share a tag group.

Add these lists to `extension.json` in any order:

```json
"tag_groups": [{ "id": "size", "name": "Size", "about": "How large it is in the game." }],
"tags": [{ "id": "small", "name": "Small", "about": "On a boat.", "group": "size" },
         { "id": "large", "name": "Large", "about": "On a tower.", "group": "size" }],
"validations": [{
  "id": "far-away", "name": "Clear from far away",
  "proves": "Its colors can be told apart when it is 32 pixels wide.",
  "stages": ["cloth"], "on": ["whole", "part"], "required": true, "evidence": true
}]
```

- A validation says what has to be true, clearly enough that two people reach the same result. Set `evidence` to ask for a file that shows it.
- By default, a tag, validation, or tool applies to every matching asset type in your extension, never to asset types from another extension. Add `"types": ["banner"]` to limit it to the ones you name.
- With `"tags": ["small"]`, a validation or tool applies only to assets with that tag. With `files`, it names pictures or texts that explain it.
- With `"requires": ["size"]` in a stage, nobody can approve it until the asset has a tag from that group. With `"optional": ["sketch"]` in an asset type, its assets only have that stage when somebody plans it.
- Keep each `id` once an asset uses it. You can change a `name` anytime.

## A guide

A guide says how to do the work well: in which order, what often goes wrong, and what helps. Write `flags/guides/start.md`, and add `"guide": "guides/start.md"` to `extension.json`. Run `glop guide flags` to read it. Run `glop install ../flags` again so agents discover it automatically. Keep it short, and put what only some people need into other files beside it.

## Tools

`glop tool ID` runs a tool. A tool has to work on every computer, so the extension names everything it needs. This one is written in Python, and `uv` gets Python and its packages. Save it as `flags/tools/stripes.py`:

```python
import sys
from PIL import Image, ImageColor
*colors, file = sys.argv[1:]
flag = Image.new("RGB", (1, len(colors)))
flag.putdata([ImageColor.getrgb(color) for color in colors])
flag.resize((960, 640), Image.Resampling.NEAREST).save(file)
```

Install `uv` on your computer with `pip install uv`. Then run `uv init --bare --name flags-tools tools` and `uv add --project tools pillow` in `flags`. That writes `tools/uv.lock` with the exact version of each package.

Add this to `extension.json`:

```json
"tools": [{
  "id": "stripes", "name": "Stripes", "use": "Draws a flag with a stripe for each color, from top to bottom.",
  "stages": ["sketch", "cloth"], "args": "COLOR ... FILE.png",
  "run": ["uv", "run", "--project", "./tools", "--frozen", "--no-sync", "./tools/stripes.py"]
}],
"prepare": [{ "run": ["uv", "sync", "--project", "./tools", "--locked"], "lock": "tools/uv.lock" }],
"programs": { "uv": { "version": "0.14.0",
  "windows-x64": { "get": "https://files.pythonhosted.org/packages/bf/58/06a44d31faa6c149eb8ff52b5f8788a1a7ab49a99600d648c49c96d0f53d/uv-0.14.0-py3-none-win_amd64.whl", "sha256": "bf2aa77b0798ddc74520593c4a89f37deca603761eec08a792587a934f42ecb3", "file": "uv-0.14.0.data/scripts/uv.exe" },
  "mac-x64": { "get": "https://files.pythonhosted.org/packages/cc/44/25800c67dc2bfc113b878c51d46efb9de2db785315106197530caa393fdf/uv-0.14.0-py3-none-macosx_10_12_x86_64.whl", "sha256": "278b26679b8213678e50c675d44fe374086ae4451c10503021fba1745af1317f", "file": "uv-0.14.0.data/scripts/uv" },
  "mac-arm64": { "get": "https://files.pythonhosted.org/packages/4f/b6/53273f03693939d28b735d44d37dadd578187efefab8f91e1b3fdfb5dbfe/uv-0.14.0-py3-none-macosx_11_0_arm64.whl", "sha256": "facb765f1064d5831935155ff350e181a691aeb57671edac3df03e4fc19c43ee", "file": "uv-0.14.0.data/scripts/uv" },
  "linux-x64": { "get": "https://files.pythonhosted.org/packages/82/2e/71128f4d8235d7d82560f0c9ab305f26880a2122e4402f464dff7aae14f1/uv-0.14.0-py3-none-manylinux2014_x86_64.manylinux_2_17_x86_64.whl", "sha256": "db600d1278ae358b79cad74f956e1e147a9d234303dbf67c2749bb9f0446bb66", "file": "uv-0.14.0.data/scripts/uv" }
} }
```

- Now run `glop tool stripes navy white flag.png` in `harbor` to draw a flag.
- A tool runs in the folder you are in. In `run`, a word starting with `./` is a file of the extension, and any other word stays as written.
- `prepare` runs once, and again whenever its `lock` changes.
- `programs` are ZIP files that glop downloads. Find the `uv` files and their SHA256 values at https://pypi.org/project/uv/#files, including `windows-arm64` and `linux-arm64`.

## File types

An extension can show file types that glop does not know yet. This example shows a `.flag.json` file, such as `{ "stripes": ["navy", "white"] }`, as a flag. Add this to `extension.json`:

```json
"file_types": [{
  "id": "flag", "name": "Flag", "icon": "flag", "endings": { ".flag.json": {} }, "cover": true,
  "backend": "flag.mjs", "page": "page/flag.js", "style": "page/flag.css"
}]
```

`backend` reads a file and says what the page needs to know. Save it as `flags/flag.mjs`:

```js
export default {
  measure(file) {
    const { stripes } = JSON.parse(file.read(0, file.size).toString());
    return { width: 960, height: 640, more: { stripes } };
  },
};
```

`page` draws it with React. Save it as `flags/page/flag.js`:

```js
import { createElement as draw } from 'react';

const Flag = ({ file }) => {
  const stripes = file.more?.stripes ?? []; // nothing is there until glop has read the file
  const high = 640 / stripes.length;
  const all = stripes.map((color, n) => draw('rect', { y: n * high, width: 960, height: high, fill: color }));
  return draw('svg', { className: 'flag', viewBox: '0 0 960 640', role: 'img', 'aria-label': file.name }, ...all);
};

export default {
  Small: Flag, // on a card
  Inline: Flag, // in a text
  // Open in the viewer, alone or beside another one
  useFull: ({ files, frame }) => ({
    view: frame(files.map((file) => ({ state: 'there', shows: draw(Flag, { file }) }))),
  }),
};
```

`style` sets how it looks and applies only to what this extension draws. Save it as `flags/page/flag.css`:

```css
.flag {
  display: block;
  width: 100%;
  height: 100%;
  max-height: var(--tallest); /* where it is open on a page */
}
```

- **Extension code runs with your full permissions.** Only install extensions from sources you trust.
- **A `backend` that never finishes holds up glop** for every project, so read only as much of a file as you need.
- The longest file ending wins, so `.flag.json` matches before `.json`. An extension cannot be installed if another one already uses the same file ending.
- A file type works only in projects that use your extension. In other projects, glop shows those files as if your extension were not installed.
- Outside your extension, the file type is called `flags/flag`, so another extension can have a `flag` too.
- `measure` can return `width` and `height` together, `seconds`, `names` for companion files it needs, and `more` for any extra data your page reads. Return nothing if a file is still being written.
- Put `page` and `style` in the same subfolder of their own, since the browser can read everything inside it. A style cannot reference a separate image file, such as `url(dot.png)`, so embed images as `data:` addresses instead. Your page code can import `react` and `glop/page` for glop widgets such as `Icon`, `Loading`, and `TimeBar`.
- An open dashboard updates on its own when you save any of those three files, without losing your place. If you edit another file they import, raise `version`.
- If something goes wrong, only files of that file type lose their preview. The top of the dashboard explains why, and `glop extensions` does too (except for errors that happen while drawing in the browser). Errors from `measure` on a single file go to `.glop/serve.log` in your home folder.

## Views

A view is a way to show the records of a tab, such as the list or the board. This example shows them as pennants. Add this to `extension.json`:

```json
"views": [{
  "id": "pennants", "name": "Pennants", "icon": "flag", "after": "grid",
  "lines": "groups", "opens": "over",
  "page": "page/pennants.js", "style": "page/pennants.css"
}]
```

`page` draws the view with React. Save it as `flags/page/pennants.js`:

```js
import { createElement as draw } from 'react';
import { CardsHeading, Lines, RecordLink, Room, recordOf } from 'glop/page';

const WIDE = 220; // about as wide as each one gets
const heights = { heading: 60, row: 72 };

/** The records of a tab as small flags on a line. */
export default function Pennants({ list, place, width }) {
  const across = Math.max(1, Math.floor(width / WIDE));
  const heading = (group, at, shown) => draw(CardsHeading, { shown, group, at, place });
  const row = ({ lines, shown }) => {
    const records = lines.map(recordOf).filter(Boolean); // those further down are still on their way
    const pennants = records.map((record) => draw('li', { key: record.id }, draw(RecordLink, { shown, row: record })));
    return draw('ul', { className: 'pennants', style: { '--across': across } }, ...pennants);
  };
  return draw(Room, { kind: 'cards' }, draw(Lines, { list, across, heights, heading, row }));
}
```

`style` applies only to what this view draws. Save it as `flags/page/pennants.css`:

```css
.pennants {
  display: grid;
  grid-template-columns: repeat(var(--across), 1fr);
  gap: var(--spacing-3);
  margin-top: var(--spacing-4);
  border-top: 2px solid var(--color-line-strong); /* the line they hang on */
}
.pennants li {
  position: relative;
  isolation: isolate; /* what lies behind its name stays in front of everything around */
  min-height: 56px;
  padding: var(--spacing-2) var(--spacing-5) var(--spacing-2) var(--spacing-3);
}
.pennants li::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--color-blue-wash);
  clip-path: polygon(0 0, 100% 0, calc(100% - 16px) 50%, 100% 100%, 0 100%);
}
```

A tab shows the view only when the project names it. In `glop/pages.json`, add `"flags/pennants"` to the `views` of a tab, as in `"views": ["list", "grid", "flags/pennants"]`. The first one is the view the tab starts with.

- `after` or `before` names the view that yours stands beside. Without it, yours comes last.
- `lines` sets how records are arranged: in `groups` stacked top to bottom, or in `columns` side by side. Use `days` for an activity view, such as on an Activity tab.
- `opens` says where a click opens a record: `beside` the view or `over` it.
- Add `"nests": true` if your view shows records under the ones they belong to, and `"widest": true` if it has a column for each property.
- Your view gets `list`, `place`, `name`, `width`, `open` and `options`. Give `list` to `Lines`, which loads only the records near the screen. `open` is the record that is open beside the view.
- To let a project set options for your view, read them from `options`. A tab sets them, as in `"options": { "size": "large" }`. glop passes `options` through as written.
- If something goes wrong, only this view fails. The other views of the tab still work.

### Standalone views

A view can also show something other than records, such as a map of the harbor. Set `lines` to `none` and leave out `opens`, `nests`, and `widest`.

It has a tab to itself. The project adds that tab in `glop/pages.json`, without `data`:

```json
{ "id": "harbor", "name": "Harbor", "views": ["flags/harbor"] }
```

Your view gets only `name`, `width`, and `options`. Wrap it in a `Room` from `glop/page` so it scrolls.

### All glop widgets

`glop/pieces` has every widget on the dashboard, such as cards, pills, and menus. Unlike those in `glop/page`, they can change or be removed in any new version of glop.

To see them all, add the Look dev page to `glop/pages.json`. It comes with glop, so there is nothing to install:

```json
{
  "id": "look-dev", "name": "Look dev", "icon": "shown",
  "tabs": [
    { "id": "basics", "name": "Basics", "views": ["look-dev/basics"] },
    { "id": "records", "name": "Records", "views": ["look-dev/records"] },
    { "id": "styles", "name": "Styles", "views": ["look-dev/styles"] }
  ]
}
```

## Sections

Details is divided into titled sections, such as Description and Properties. This example shows a task's priority as signal flags. Add this to `extension.json`:

```json
"sections": [{
  "id": "signals", "name": "Signals", "after": "description",
  "types": ["task"], "properties": ["priority"],
  "page": "page/signals.js", "style": "page/signals.css"
}]
```

`page` draws the content under the section's title. Save it as `flags/page/signals.js`:

```js
import { createElement as draw } from 'react';

const COLORS = { must: ['crimson', 'gold'], nice: ['seagreen'] };

/** The priority of a record as signal flags. */
export default function Signals({ record }) {
  const colors = record.properties.priority.flatMap((one) => COLORS[one] ?? []);
  const flags = colors.map((color) => draw('span', { key: color, style: { background: color } }));
  return draw('div', { className: 'signals' }, ...flags);
}
```

`style` applies only to what your extension draws. Save it as `flags/page/signals.css`:

```css
.signals {
  display: flex;
  gap: var(--spacing-2);
}
.signals span {
  width: 60px;
  height: 40px;
  clip-path: polygon(0 0, 100% 50%, 0 100%);
}
```

- **A section with a `page` appears only on records that have one of its `properties`,** so glop doesn't load your code just to find nothing to show. Here the project needs a `priority` property with the choices `must` and `nice`.
- `types` limits it to some types of records: `epic`, `task`, `asset`, `user`, `validation` or `tool`. Leave it out for all of them.
- `after` or `before` names the section yours stands next to: `problems`, `description`, `open-work`, `work`, `direct-reports`, `mentions`, `properties`, or `activity`, or one from an extension such as `flags/signals`. Without either, yours comes last.
- Your code receives `record`, `files`, and `shown`. `record` has `id`, `name`, and `properties`, and `shown` is passed to widgets from `glop/page`, such as `RecordLink`.
- A section can also list records without any code. Leave out `page`, `style` and `properties`, and say what it lists as in a tab of `glop/pages.json`. `by` names the properties that lead to the record: `"data": "work", "by": ["requested-by"], "types": ["user"]` lists everything that a user asked for.
- If a project does not have the section's `data` or `properties`, the section is left out without a warning. `glop extensions` warns only about names that can't work here, not about properties a project might define itself.
- If something goes wrong, only this section fails.

## Properties

An extension can add properties to epics, tasks, and assets. This example adds the colors of a flag. Add this to `extension.json`:

```json
"properties": [{
  "id": "colors", "name": "Flag colors", "types": ["epic", "task", "asset"],
  "kind": "flags/stripes", "after": "priority"
}],
"property_kinds": [{
  "id": "stripes", "as": "text",
  "page": "page/stripes.js", "style": "page/stripes.css"
}]
```

A property's `kind` can be `text`, `number`, `share` (from 0 to 1), `date`, or `choice` (with a list of `choices`). It can also be a property kind from an extension, which draws the value its own way. Save this one as `flags/page/stripes.js`:

```js
import { createElement as draw } from 'react';

/** The colors of a flag, from left to right. */
export default function Stripes({ value }) {
  const colors = value.split(' ');
  const width = 100 / colors.length;
  const stripes = colors.map((color, n) => `${color} ${n * width}% ${(n + 1) * width}%`);
  const background = `linear-gradient(to right, ${stripes})`;
  return draw('span', { className: 'stripes', role: 'img', 'aria-label': value, title: value, style: { background } });
}
```

And this as `flags/page/stripes.css`:

```css
.stripes {
  display: inline-block;
  width: 24px;
  height: 14px;
  border: 1px solid var(--color-line-strong);
  vertical-align: middle;
}
```

- Outside your extension, use the full ID: `glop set TASK --flags/colors "crimson gold"`.
- `types` says which records can have the property: `epic`, `task`, or `asset`.
- `as` sets how glop saves, sorts, and searches values of a property kind: as `text`, `number`, or `date`. Your code receives the property's `value` and `name`.
- `after` or `before` names the property yours stands next to. Without either, yours comes after the others.
- **A project defines its own properties the same way in `glop/properties.json`,** without `after` and `before`: `{ "format": 1, "properties": [...] }`. They can have a kind from your extension too: `"kind": "flags/stripes"`.
- If your code fails, the plain value is shown.
- Without your extension, its values stay saved, but nobody can see or change them. A project's own property with one of your kinds shows its values as plain text.

## Restrictions

- **A program not listed in `programs`,** such as plain `python`. Other computers might not have it, or might have another version.
- **A path that leads out of the folder,** starts with `/`, or contains `\`.
- **Another extension with the same `id`,** unless somebody adds `--replace`.

While you work on an extension in a folder, glop still shows its assets, but nobody can change them until you fix what is wrong. If glop cannot read `extension.json` at all, those assets show as Invalid until then. Invalid ZIP or repo extensions cannot be installed.

## Sharing your extension

- **As a repo:** Put `flags` on GitHub. For each new version, raise `version` and push a tag such as `v0.1.0`. Others run `glop install https://github.com/OWNER/flags` in their project and get the newest tag. The project remembers that address, so everyone else on the team only runs `glop install`.
- **As a ZIP:** Run `git archive --output flags.zip v0.1.0` to make one. People can install it from disk, or from an address that ends with `.zip`. A project remembers only the web address. When you try the ZIP yourself, add `--replace` so it takes the place of your folder. Run `glop install ../flags --replace` to switch back.
