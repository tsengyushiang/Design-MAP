# Design: Feature Spec

Goal: create static screens that share tokens and components. Design was built first, then
[Review](review.md).

## Areas

The header switches between two areas, each with its own plain row of tabs.

- **Projects** (專案): Screens, History, Map.
- **Design system** (設計規範): Tokens, Terminology, Components, History. It needs no project;
  tokens are shown as a specimen sheet, shared components on a built-in screen.

A visible "New project" button sits in the header. The project menu switches projects and deletes
the open one, with its screens, comments and history, after a confirmation.

People review and ask; agents make the changes to screens. There are no buttons to add screens, to set what a
click does, to place components or to edit an element: those are asked for in a comment.

## Interaction map

An overview that reads at a glance. Screens are live previews in columns, by the clicks it takes to
reach them from the start. Every click that leads elsewhere has its own arrow, drawn with level and
upright lines only, from the framed element to the screen, and labelled with it. All arrows look the
same. There is no side panel. Pointing at a screen or a label leaves only its own arrows; clicking it
opens the screen. Clicks that only change blocks draw no arrow: the screen shows their number. The
map zooms with buttons or Ctrl and the wheel. Page or modal and the start screen are set by the agent;
a new project starts at `home`.

## App style

The app itself follows Tailwind conventions in plain CSS (no Tailwind package): slate neutrals, one
violet accent, buttons ranked primary, secondary, ghost and danger, each with hover, active, focus
and disabled states. The variables are in `src/styles/theme.css` and start with `--ui-`, so they
never meet the design tokens of the user.

## Design system

Tokens, terminology, component styles, shared components and fonts belong to the whole app, not
to a project. Every project must follow them.

- One store, `.system` in the data folder, with its own version history (number, time, source,
  what changed). Any version can be restored; all projects follow.
- Each project holds a copy, so previews and downloads are self-contained. The copy cannot
  diverge: it is written again when the project is opened, when the system changes, after a
  restore and after an outside edit. The state before is kept as a version of the project.
- People and agents both change the system through its own operations. Agents cannot write the
  copies in a project.
- Agents cannot write a screen that breaks the system: other style sheets, `<style>` or style
  attributes, words listed under `avoid`, or component copies that differ. Screens that already
  do, or were edited outside the app, are reported on the Screens page and by `check_screens`.
- There is no login, so anyone who can open the app can change the system.
- When it is first created, the system takes the design of the existing projects. The optional
  setting `SEED_PROJECT` names the one that wins when they differ.

## V1

### Project
- Create a new project or open one made by MAP. In the Kubernetes deployment a project is a named
  folder in the data volume. The layout is in [review.md](review.md#output-format).
- A new project has `tokens.css`, `components.css`, a `README.md` with rules for agents, and one empty screen.

### Screens

- The list shows every screen; its menu renames, duplicates and deletes one.
- Every screen links `styles/tokens.css` and `styles/components.css`.

### Editor

- Preview only, no code view. It reloads when files change, not when a comment is added, so an open
  modal or tab stays open.
- The preview behaves like the site by default. "Annotate" (C, Esc to stop) makes clicks select
  elements: the one under the pointer is framed first. It sits with Reload and "Show hidden blocks" in a toolbar floating over the preview.
  Hidden blocks can be shown in either mode. Switching keeps the open modal and tabs.
- Desktop, tablet and mobile are nested bars above the preview.
- A download button saves the project as a zip.
- No drag-and-drop canvas: screens are built by agents.

### Tokens
- Tokens are edited as YAML in `styles/tokens.yaml`, next to a preview. `tokens.css` is generated on save.
- A token may say when to use it: `primary: { value: "#2563eb", description: Main actions }`, or the same
  on two lines. The short form `primary: "#2563eb"` stays valid. Agents read the descriptions
  (`list_tokens`) before choosing; `add_token` and `update_token` take one and updates keep it.
- The Design tokens page shows only tokens: swatches, type specimens, spacing bars, radius boxes and
  shadows, each with its name, value and description.
- Fonts can be uploaded.


### Comments
- One comment box. A comment is about the selected element or, with nothing selected, the whole
  screen. New screens are asked for there too.
- Typing `<>` (or the button) and then clicking the preview puts that element into the text, as
  `<label>`; the prompt says which element each one is.
- Suggestions, above the comments, list elements of one kind that look different. Choosing a look
  adds comments for the others. Variants (`button-*`, `tab`) are compared only with their own.

### Project history
- A version is one round: the requests in a prompt and everything that changed until the next
  prompt. The card lists the requests and what changed; Compare shows before and after.
- The first version is the project before any request. Saves in between are kept but not listed.

### System history

- Versions are listed on the left. Choosing one shows, on the right, its changed lines in
  tokens.yaml, terminology.yaml, the component styles and components (`get_system_diff`).

### Terminology
- `terminology.yaml` lists the words screens use, per language, and words to avoid.
- Agents read it through MCP, and prompts tell them to follow it.

### Languages
- The app is available in English and Traditional Chinese.

### Components

- Styles and states live in `components.css` as classes, including `button-secondary`,
  `button-danger` and `tab` (with `aria-selected` on the one shown first).
- Shared components are copied into screens by agents and kept in sync; see V3 of the review spec.

### Agents (MCP)

Projects and files (`list_projects`, `create_project`, `open_project`, `list_files`, `read_file`,
`update_file`), screens and map (`create_screen`, `set_kind`, `set_start`, `get_map`,
`add_interaction`, `update_interaction`, `delete_interaction`, `set_hidden`), the token, terminology,
style and component operations, `check_screens`, the design system versions, and the review
operations in the review spec. Deleting a project is not offered to agents.

### Shared with Review
Element IDs, file storage, download and safety rules follow [review.md](review.md).
