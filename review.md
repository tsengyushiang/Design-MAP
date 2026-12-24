# Review: Feature Spec

Goal: agents build pages under shared rules, and designers take part in review.

- Users: developers and designers.
- Agents are external and connect through MCP. MAP runs no AI model.
- People never need to read code.

## Phases

| Phase | Scope |
|---|---|
| V1 | Open, preview, comment, agent edits, version compare, download |
| V2 | Usage guide, preview mode, frozen states |
| V3 | Shared component sync, templates |
| Later | localhost sites, team sharing |

V1 to V3 are built, and MAP runs on Docker Desktop Kubernetes.

## V1

### Open
- Open a project folder; its files are edited in place. In the Kubernetes deployment projects are
  folders in the data volume, chosen by name. Run without it (`npm start`), a full folder path.
- Editor: preview only, no code view.
- Reload button and automatic reload on file change.

### Element IDs
- The server adds `data-map-id` to every element of a page that lacks it; agents never invent one.
  IDs are unique in the project. Duplicated IDs get a new one, except the first.
- `data-map-key` names an element within its component or feature. It is needed on everything a
  person can act on and everything a step or comment points at. Repeated items made by JavaScript
  also carry `data-map-item`, a stable value of the data.
- IDs are carried over by key when a file is rewritten or a component changes, whatever the order.
- `data-map-rev="<request id>"` records the latest request that changed an element. The agent sets it.
- Writing returns warnings for missing, duplicate or removed keys, lost references, missing files
  and code that needs a server. They do not stop the write.
- Project JavaScript must not depend on `data-map-*`: a download can remove them.

### Comments

Comments are written in one box. It is about the selected element, or the whole screen when nothing
is selected. Numbered markers show on the preview.

| Field | Description |
|---|---|
| `id` | Request ID |
| `screen` | Screen name |
| `elementId` | `data-map-id` of the element, or of its static parent; the body for the whole screen |
| `item`, `key`, `selector` | Find an element made by JavaScript inside that parent |
| `step` | The step of the guide it is about |
| `component`, `variant` | For a comment on a component (kept with the design system, ids `c1`…) |
| `frozen` | The clicks, hovered and focused elements that bring the state back |
| `elementText` | Visible text, for reference |
| `whole` | About the screen as a whole |
| `refs` | Elements the text points at, written in it as `<label>` |
| `state` | `default`, or the held states such as `hover focus` |
| `version` | Version the comment was made on |
| `viewport` | Width and height |
| `comment` | What should change |
| `reference` | Optional `data-map-id` of an element to match |
| `status` | `open` / `sent` / `resolved` (reopen returns to `open`) |

### Hand off

Agents read comments through MCP, or the user copies a prompt:

```
Screen: features/users/users.html (version 3)

Request r12 (viewport 1440x900)
Element: data-map-id="el-7f3a" ("新增"), state: default
Change: 點 [1 新增] 時在 [2 列表] 下面加一個表格
[1 新增] is data-map-id="el-7f3a" in features/users/users.html
[2 列表] is data-map-id="el-22b1" in features/users/users.html

Rules:
- Change only what is listed.
- Interactions are real JavaScript in the feature or component. Pages must still work when double-clicked.
- Keep data-map-id and data-map-key. Give new interactive elements a data-map-key, and repeated items a data-map-item.
- Set data-map-rev="<request id>" on changed or new elements.
- When an interaction is added, changed or removed, update the map.
- A new screen: create_screen, link to it, and add its steps. A change to a component: update_component.
- Use the words in terminology.yaml and the existing tokens and components. Ask before creating new ones.
- Fix the warnings that writing returns before marking a request resolved.
```

A request about the whole screen says `About: the whole screen` instead of an element.

### Version history and compare

- One line, no branches. A version covers the whole project.
- What people see is one version per round: it starts when new requests are sent (copying sent
  ones again starts none) and holds everything that changed until the next. It lists the requests,
  what changed, and offers Compare, Restore and Download. Stored in `.map/rounds.json`.
- Underneath, the files are saved on each change, only if content differs, with number, time,
  source and request IDs (`list_versions`).
- Compare: changed elements are highlighted in the preview, removed ones are listed.
- Requests whose `data-map-rev` is not found are listed as not changed yet.
- Restoring adds a new version to the list, marked with the one it came from. Components are not restored: every version uses the current ones.
- Any version can be viewed with "Compare", and downloaded.

### Storage
No database. The server writes plain files into `.map/` in the project folder. The design system
is a folder of its own, `.system`, with its own history.

```
.map/
  comments.json     all comments
  brief.md          design brief of the project
  prompts.json      messages typed to agents, the calls made for them and the files changed
  rounds.json       one entry per prompt sent: time, save it started from, requests
  versions/
    1/              full copy of the project files
      meta.json     number, time, source, request IDs
      files/
```

- Comments travel with the project through Git or a shared folder.
- Version history stays on this computer: `.map/.gitignore` lists `versions/`.
- Only the server writes to `.map/`. MCP file tools cannot read or write it.
- `.map/` is left out of versions, downloads and file watching.
- Files are written to a temporary file first, then renamed, so a crash does not leave half a file.

### Download
- A download button saves a zip of the whole project, or of any past version.
- Name: `<project>-v3.zip`.
- No MAP script or history. `data-map-*` attributes are kept by default, with an option to remove them.

### MCP tools

Review: `list_comments`, `add_comment`, `update_comment_status`, `get_prompt`, `list_versions`,
`get_version`, `restore_version`. The rest are listed in [design.md](design.md#agents-mcp). All are
served at `http://localhost/mcp`.

### Safety
- The project's JavaScript runs in a sandboxed frame without an origin, with no network
  (`connect-src 'none'`) and no form posting. The API refuses requests from it.
- MCP can read and write only inside the opened project folder. The design system is changed only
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
`insert_component`, `update_component`. An update reaches every page of every project; a copy keeps
its IDs (by key), the content of parts marked `data-map-prop`, and attributes and classes the page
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
    <name>/           demo page <name>.html, <name>.css, <name>.js
  styles/
    tokens.yaml       design tokens, as edited
    tokens.css        the same as CSS variables, generated
    base.css          global base styles
  assets/             images and fonts
  terminology.yaml    words to use
  map.json            the usage guide (not downloaded)
  README.md           rules for agents reading this folder
```

Everything works from `file://`: relative paths, plain scripts, no `fetch()` and no modules.

## Architecture
React web app, Node.js backend and MCP server, all TypeScript, on Docker Desktop Kubernetes. See
[docs/architecture.md](docs/architecture.md). Comments and version history are files (see Storage).

The tokens, base styles, components, terminology and fonts in a project are copies of the design system;
see [design.md](design.md#design-system).
