# Review: Feature Spec

Goal: agents build pages under shared rules, and designers take part in review.

- Users: developers and designers.
- Agents are external and connect through MCP. MAP runs no AI model.
- People never need to read code.

## Phases

| Phase | Scope |
|---|---|
| V1 | Open, preview, comment, agent edits, version compare, download |
| V2 | Interaction map, preview mode, element states |
| V3 | Shared component sync, style suggestions, templates |
| Later | localhost sites, team sharing |

V1 to V3 are built, and MAP runs on Docker Desktop Kubernetes.

## V1

### Open
- Open a project folder; its files are edited in place. In the Kubernetes deployment projects are
  folders in the data volume, chosen by name. Run without it (`npm start`), a full folder path.
- Editor: preview only, no code view.
- Reload button and automatic reload on file change.

### Element IDs
- On open, MAP adds `data-map-id` to elements that lack it. The untouched original is saved as version 1 first.
- IDs are unique in the project and never changed. Duplicated IDs get a new one, except the first.
- `data-map-rev="<request id>"` records the latest request that changed an element. The agent sets it.

### Comments

Comments are written in one box. It is about the selected element, or the whole screen when nothing
is selected. Numbered markers show on the preview.

| Field | Description |
|---|---|
| `id` | Request ID |
| `screen` | Screen name |
| `elementId` | `data-map-id`; the body for the whole screen |
| `elementText` | Visible text, for reference |
| `whole` | About the screen as a whole |
| `refs` | Elements the text points at, written in it as `<label>` |
| `state` | `default`, `hover`, `focus`, `active`, `disabled` |
| `version` | Version the comment was made on |
| `viewport` | Width and height |
| `comment` | What should change |
| `reference` | Optional `data-map-id` of an element to match |
| `status` | `open` / `sent` / `resolved` (reopen returns to `open`) |

### Hand off

Agents read comments through MCP, or the user copies a prompt:

```
Screen: screens/users.html (version 3)

Request r12 (viewport 1440x900)
Element: data-map-id="el-7f3a" ("新增"), state: default
Change: 點 <新增> 時在 <列表> 下面加一個表格
<新增> is data-map-id="el-7f3a" in screens/users.html
<列表> is data-map-id="el-22b1" in screens/users.html

Rules:
- Change only what is listed.
- A request may ask for a new screen or modal: create it with create_screen and connect it with add_interaction.
- A request may say what a click does: set it with add_interaction, never JavaScript.
- Keep data-map-id. Set data-map-rev="<request id>" on changed or new elements.
- Use the words in terminology.yaml.
- Use existing tokens and components. Ask before creating new ones.
- Do not add JavaScript.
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
- Restoring adds a new save.

### Storage
No database. The server writes plain files into `.map/` in the project folder. The design system
is a folder of its own, `.system`, with its own history.

```
.map/
  comments.json     all comments
  rounds.json       one entry per prompt sent: time, save it started from, requests
  allowed.json      style variants marked as allowed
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
- The preview blocks all scripts from project files. Only the MAP script runs, and it is never saved.
- MCP can read and write only inside the opened project folder. The design system is changed only
  through its own operations.
- Run locally, the server accepts connections from this computer only. In Kubernetes it answers to
  its configured host names through the cluster ingress. There is no login.

## V2

### Interaction map

- Each page or modal is a static HTML file. `map.json` describes how they connect.
- Agents write it, when a comment asks: `add_interaction`, `update_interaction`,
  `delete_interaction`, `set_kind`, `set_start`, `get_map`.
- The preview follows it: it switches screens, opens modals and changes blocks. The map view is an
  overview of live previews and arrows; see [design.md](design.md#interaction-map).

```json
{
  "start": "users",
  "screens": [
    { "id": "users", "file": "screens/users.html", "kind": "page" },
    { "id": "add-user", "file": "screens/add-user.html", "kind": "modal" }
  ],
  "interactions": [
    {
      "from": "users",
      "element": "el-7f3a",
      "trigger": "click",
      "type": "open-modal",
      "to": "add-user",
      "description": "Focus the name field when opened."
    }
  ]
}
```

### Element states

State styles (`:hover`, `:focus-visible`, `:active`, `:disabled`) are plain CSS. The preview can hold
one state on screen for a comment that was made on it; there is no control to choose a state.

### Change of blocks
A click can show, hide or toggle blocks on the same screen: tabs, accordions, filter panels and
inline messages.

- A block that starts hidden has the plain HTML attribute `hidden`. The design system's styles
  keep it hidden (`[hidden] { display: none !important; }`, added when first needed).
- In `map.json`: `type` is `show`, `hide` or `toggle`, `targets` lists `data-map-id`s and `to`
  is the screen itself. One element can have several, so a tab shows one panel and hides the
  others. Hiding is applied first.
- No JavaScript in project files: the preview applies the changes. Reloading starts over.
- People ask for it in a comment, pointing at the trigger and the blocks with `<>`. Hidden blocks
  can be shown from the preview toolbar.
- A clicked `tab` is marked `aria-selected` among its siblings.
- MCP: `add_interaction` and `update_interaction` take `targets`; `set_hidden` sets `hidden`.
- The hand-off prompt lists the interactions of each screen, so a developer can build them.

```json
{ "from": "users", "element": "el-tab2", "trigger": "click", "type": "show", "to": "users",
  "targets": ["el-panel2"], "description": "" }
```

## V3

### Shared components
- `components/` is the source of truth. Screens contain copies marked `data-map-component="<name>"`.
- Updating a component updates its copies, keeping each copy's props and IDs.
- Copies edited by hand are never overwritten silently: show the difference and ask.
- People ask for it in a comment. MCP: `list_components`, `get_component`, `create_component`,
  `insert_component`, `update_component`

### Suggestions and templates

Templates are built in (or saved by earlier releases) and used by agents through `create_screen`.
Suggestions are a section on Screens that lists elements of one kind with different looks.
- Group similar elements by structure and actual style, with counts and locations.
- Each look is a card: "Use this one" turns the others into change requests; "This is fine too" accepts a variant.

## Output format

```
my-project/
  screens/          one HTML per page or modal
  styles/
    tokens.yaml       design tokens, as edited
    tokens.css        the same as CSS variables, generated
    components.css    component styles and states
  components/         shared component HTML and components.json
  templates/          screen templates
  assets/             images and fonts
  terminology.yaml    words to use
  map.json            screens and interactions
  README.md           rules for agents reading this folder
```

## Architecture
React web app, Node.js backend and MCP server, all TypeScript, on Docker Desktop Kubernetes. See
[docs/architecture.md](docs/architecture.md). Comments and version history are files (see Storage).

The tokens, component styles, terminology and fonts in a project are copies of the design system;
see [design.md](design.md#design-system).
