# Review: Feature Spec

Goal: agents build pages under shared rules, and designers take part in review.

- Users: developers and designers.
- Agents are external and connect through MCP. MAP runs no AI model.
- People never need to read code.

## Phases

| Phase | Scope |
|---|---|
| V1 | Open, preview, comment, agent edits, download |
| V2 | Usage guide, preview mode, frozen states |
| V3 | Shared component sync, templates |
| Later | localhost sites, team sharing |

V1 to V3 are built, and MAP runs on Docker Desktop Kubernetes.

## V1

### Open
- Open a project folder; its files are edited in place. Files changed outside the app are taken in
  by themselves: IDs, links and `index.html` are brought up to date. In the Kubernetes deployment projects are
  folders in the data volume, chosen by name. Run without it (`npm start`), a full folder path.
- Editor: preview only, no code view.
- Reload button and automatic reload when the page shown changes.

### Element IDs
- The server adds `data-map-id` to every element of a page that lacks it; agents never invent one.
  IDs are unique in the project. Duplicated IDs get a new one, except the first.
- `data-map-key` names an element within its component or feature. It is needed on everything a
  person can act on and everything a step or comment points at. Repeated items made by JavaScript
  also carry `data-map-item`, a stable value of the data.
- IDs are carried over by key when a file is rewritten or a component changes, whatever the order.
- `data-map-rev="<request id>"` records the latest request that changed an element. The agent sets it.
- Writing returns warnings for missing, duplicate or removed keys, lost references, missing files
  and code that needs a server. They do not stop the write. So do a duplicated HTML
  `id`, an absolute path, a resource outside the platform, a link or dialog opener without a step, and,
  after an import, a map with no steps.
- Project JavaScript must not depend on `data-map-*`: they are MAP's own records.

### Comments

Comments are written in one box, in a window beside what was picked. It is about that element, or the
whole page when nothing is picked. Numbered markers show on the preview and open their comments when
clicked.

| Field | Description |
|---|---|
| `id` | Request ID |
| `screen` | Screen name, or the `spec/` page |
| `time`, `resolvedAt` | When it was made, and when marked done |
| `told` | An agent has been told of it |
| `elementId` | `data-map-id` of the element, or of its static parent; the body for the whole screen |
| `item`, `key`, `selector` | Find an element made by JavaScript inside that parent |
| `step` | The step of the guide it is about |
| `component`, `variant` | For a comment on a component: of the design system (kept there, ids `c1`…) or the project's own (ids `p1`…) |
| `frozen` | The clicks, hovered and focused elements that bring the state back |
| `elementText` | Visible text, for reference |
| `whole` | About the screen as a whole |
| `refs` | Elements a comment on the whole page points at, written in it as `<label>` |
| `state` | `default`, or the held states such as `hover focus` |
| `version` | For a component comment, the component's version when it was made |
| `baseline` | How things were when asked: the elements carrying the request ID, or the tokens a component uses |
| `viewport` | Width and height |
| `comment` | What should change |
| `reference` | Optional `data-map-id` of an element to match |
| `status` | `open` (waiting) / `resolved` (taken; sending again returns to `open`). Implemented is seen from `data-map-rev` and the baseline, not stored |

### Hand off

Agents read comments through MCP, or the user copies a prompt:

```
Project: admin (pass it as "project" to every tool)

Screen: features/users/users.html

Request r12 (viewport 1440x900)
Element: data-map-id="el-7f3a" ("新增"), state: default
Change: 點 [1 新增] 時在 [2 列表] 下面加一個表格
[1 新增] is data-map-id="el-7f3a" in features/users/users.html
[2 列表] is data-map-id="el-22b1" in features/users/users.html

Rules:
- This whole message is the "prompt": send it with your first tool call, then pass the "turn" that call returns.
- Change only what is listed.
- Interactions are real JavaScript in the feature or component. Pages must still work when double-clicked.
- Keep data-map-id and data-map-key. Give new interactive elements a data-map-key, and repeated items a data-map-item.
- Set data-map-rev="<request id>" on changed or new elements.
- When an interaction is added, changed or removed, update the map (add_interaction, update_interaction, delete_interaction).
- A new screen: create_screen, link to it, and add its steps. A change to a component: update_component.
- Update the pages of spec/ that describe what changed, in the same go.
- Use the words in terminology.yaml and the existing tokens and components. Ask before creating new ones.
- Fix the warnings that writing returns.
- When all of it is done, call report_done with one line of what was done, in the user's language.
- Do not try the result out yourself, in a browser or by running it: the user checks it in the app.
```

A request about the whole screen says `About: the whole screen` instead of an element.

### Storage
No database. The server writes plain files into `.map/` in the project folder. The design system
is a folder of its own, `.system`; each project holds a copy. No earlier states are kept.

```
.map/
  comments.json     all comments
  prompts.json      messages typed to agents, the calls made for them and the files changed
  failures.json     failed calls of agents
```

- Comments travel with the project through Git or a shared folder.
- Only the server writes to `.map/`. MCP file tools cannot read or write it.
- `.map/` is left out of downloads and file watching.
- Files are written to a temporary file first, then renamed, so a crash does not leave half a file.

### Download
- Download, inside Share, saves a zip of the project to deliver.
- Name: `<project>.zip`.
- No MAP script or records. `data-map-*` attributes are kept.
- For developers it adds `steps.html` and writes `README.md` for them (see [design.md](design.md)).

### Export and import
- "Export the whole project" saves one file, `<project>.designmap`, to keep a copy or to move the
  project to another MAP. It holds everything: screens, spec, its copy of the design system, images
  and fonts, `map.json` and comments. The messages and statistics in `.map/` go with it unless
  unticked (they are ticked to begin with); with them it holds what was typed to agents, in their words.
- It also holds the comments on the design system, which all projects share, and the components they
  are on. Importing adds those that are not there yet and changes none that are: a comment already
  there is not added twice, and a component is added only where the system lacks it. The rest of the
  design system, and the record of messages about it alone, stay behind; the project runs on its own copy.
- "Import a project" on the new-project page makes a project of such a file, under its name or
  another. It never overwrites one. Paths that lead outside the project refuse the whole file. So does
  a file that is no export of MAP. An upload is at most 200 MB and unpacks to at most 500 MB.

### MCP tools

Review: `list_comments`, `get_prompt`. People
write comments in the app; agents only take them. The rest are listed in [design.md](design.md#agents-mcp). All are
served at `http://localhost/mcp`.

### Safety
- The project's JavaScript runs in a sandboxed frame without an origin, with no network
  (`connect-src 'none'`) and no form posting. It loads nothing from outside the platform: images,
  scripts, styles, fonts, media and frames come from this server, `data:` or `blob:`, and it cannot
  be sent to another site. The API refuses requests from it.
- In the browser that measures layouts every request is answered by the server, and no host name
  resolves.
- MCP can read and write only inside the folder of the project a call names. The design system is changed only
  through its own operations.
- Run locally, the server accepts connections from this computer only. In Kubernetes it answers to
  its configured host names through the cluster ingress. There is no login.

## V2

### Usage guide (the map)

`map.json` records how to operate the screens. The project's JavaScript does the work. Agents write it
while building or analysing, and update it when interactions change. See
[design.md](design.md#screens-page).

```json
{
  "start": "users",
  "interactions": [
    {
      "id": "i1",
      "from": "users",
      "element": "el-7f3a",
      "trigger": "click",
      "type": "open-modal",
      "to": "users",
      "target": "el-22b1",
      "description": "The add dialog opens",
      "notes": "The cursor starts in the name field",
      "order": 1
    }
  ]
}
```

- `trigger`: click, hover, focus, input or keypress (with `keyName`). `type`: navigate (`to`),
  open-modal (`target`, a modal in the same feature) or update.
- Agents name elements by key; the server stores IDs. An element made by JavaScript keeps `key`
  and `item`, with the ID of its static parent.

### Element states

State styles (`:hover`, `:focus-visible`, `:focus-within`, `:active`, `:disabled`) are plain CSS that
the preview can also hold. See [design.md](design.md#freezing-a-state).

## V3

### Components
See [design.md](design.md#components). MCP: `list_components`, `get_component`, `create_component`,
`insert_component`, `update_component`, `delete_component`. An update of a project's own component
reaches its pages at once; one of the design system reaches a project when it is synced. A marked
copy keeps its IDs (by key), the content of parts marked `data-map-prop`, and attributes and classes the page
added.

### Templates

Templates (blank, list, form) are used by agents through `create_screen`.

## Output format

```
my-project/
  index.html          entry point, links to every feature
  features/
    <name>/           <name>.html, <name>.css, <name>.js
  components/
    <name>/           the copy of the design system's components: <name>.html (demo page), .css, .js
  project-components/
    <name>/           components the project made itself, laid out the same way
  styles/
    tokens.yaml       design tokens, as edited
    tokens.css        the same as CSS variables, generated
    base.css          global base styles
  assets/             images and fonts
  terminology.yaml    words to use
  spec/               the project specification, HTML pages
  map.json            the usage guide
  README.md           rules for agents reading this folder
```

Everything works from `file://`: relative paths, plain scripts, no `fetch()` and no modules.

## Architecture
React web app, Node.js backend and MCP server, all TypeScript, on Docker Desktop Kubernetes. See
[docs/architecture.md](docs/architecture.md). Comments and records are files (see Storage).

The tokens, base styles, components, terminology and fonts in a project are copies of the design system;
see [design.md](design.md#design-system).
