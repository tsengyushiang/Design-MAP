# Design: Feature Spec

Goal: create working screens that share tokens and components, ready to deliver. Design was built first, then
[Review](review.md).

## Areas

The header switches between two areas, each with its own plain row of tabs.

- **Projects** (專案): Screens, History, Statistics.
- **Design system** (設計規範): Tokens, Terminology, Components, History. It needs no project;
  tokens are shown as a specimen sheet, components one variant at a time.

A visible "New project" button sits in the header. The project menu switches projects and deletes
the open one, with its screens and comments, after a confirmation.

People review and ask; agents make the changes to screens. There are no buttons to add screens, to set
what a click does, to place components or to edit an element: those are asked for in a comment.

## Screens page

Three columns: where to look, the screen, and what happened.

- **Left:** the screens; under the open one, its steps from `map.json`, in order, without numbers: a hollow mark and grey text for one that is
  not on the screen yet.
  Those marks are there before any step is chosen and follow the screen as it changes. Choosing a step frames the element and shows the expected result
  and notes beside it. A step can be commented on. Steps that point at
  something gone are marked. The map only records: it drives nothing, and there is no map page.
- **Middle:** the screen, as tall as the window, running its own JavaScript.
- **Right:** what matters now. At the top the last thing an agent did and how long ago (green for a
  minute; the server sees only tool calls, so not when an agent is thinking or done), with two
  buttons that open windows: the brief, and the history (every message typed to agents with the files
  it changed, and implemented comments, in one line of time, newest first: a comment stands where it was
  taken). The same minute puts ● before the browser tab's
  title and a green dot on its icon, for the open project. Below, the message being worked on (執行中), which
  stays as the last one (剛完成) after the agent stops, and the comments not yet implemented; then the comment box.
- **Mark interactions** (標示互動), in the screen's toolbar, frames every element of the screen that
  has a step, so that what can be done there is seen at once.

The page follows what happens on the server by itself, and connects again after the server was away.

## Context

So that a project can be picked up again, by the same person or someone else.

- The unit is one message a person typed to an agent. The server only sees tool calls, so every
  tool takes `prompt`, the message word for word, and refuses without it. Calls in a row with the
  same message are one record, unless two hours lie between them.
- A short answer ("好") says nothing alone, so every call also takes `replyingTo`: what the agent
  had said that the message answers, or an empty string. It is shown above the message, in the
  history window and in `get_context`. The same words answering something else are a new record.
- A record holds the message and what the server saw: every tool call with what it was about, and
  the files changed. The words are as the agent passed them on.
- The copies of the design system that a new project is given are not listed.
- It appears on the Screens page with the first call and grows with each one.
- The brief is a few hundred words: the product, its users, decisions and reasons, what is left.
  Agents keep it current with `update_brief`, people edit it on the Screens page.
- `get_context` returns the brief and the latest messages with their files.
- Kept in `.map/` (`brief.md`, `prompts.json`), so it is not part of versions or downloads. There is no
  login: anyone who can open the app can read what was typed.
- Every tool call names its project (`project`), so what the app shows never decides what an agent
  changes; an agent that was not told which one asks. The prompt made from comments starts with
  the project's name; otherwise the user says it.
- Two agents working on the same project at once break each other's records into pieces.

## Freezing a state

Hover, focus and opened menus vanish when the pointer leaves to write a comment. F (or F2 while
typing, or the button) freezes what is on screen: the states of the elements under the pointer and
with focus are held, events that would close things are held back, and timers and animations wait.
The screen says "Frozen"; Escape releases. A comment keeps the clicks that led there and what was
held, and "Show" does them again.

## App style

The header shows the logo, not the name: a framed element with a comment pinned to its corner and a
prompt inside (`src/features/shell/Logo.tsx`, also the tab icon). The browser tab is titled with the
open project, or the design system, followed by the app name.

The interface explains itself once and then stays out of the way: no title bar or standing
instructions on a page. What a control does is its tooltip; an empty list says so in one line.

The app itself follows Tailwind conventions in plain CSS (no Tailwind package): slate neutrals, one
violet accent, buttons ranked primary, secondary, ghost and danger, each with hover, active, focus
and disabled states. The variables are in `src/styles/theme.css` and start with `--ui-`, so they
never meet the design tokens of the user.

## Design system

Tokens, terminology, base styles (`styles/base.css`), components and fonts belong to the whole app,
not to a project. Every project must follow them.

- One store, `.system` in the data folder, with its own version history (number, time, source,
  message, what changed). Any version can be restored; all projects follow.
- A change applies to all projects at once but is not a version until a person saves it on the
  History page, which shows a dot while something is unsaved. The message box starts with what the
  agent said it changed (`summary`, required of agents), or a list of the changes, and can be
  rewritten. Unsaved changes can be discarded. Restoring is such a change too, and waits until
  nothing else is unsaved.
- Each project holds a copy, so previews and downloads are self-contained. The copy cannot
  diverge: it is written again when the project is opened, when the system changes, after a
  restore and after an outside edit.
- A component change applies to every project: copies on pages are written again from the new
  component. Past versions are shown and downloaded with the components as they are now.
- People and agents both change the system through its own operations. Agents cannot write the
  copies in a project; `styles/base.css` is written with `update_file`.
- Agents cannot write a page that breaks the system: `<style>`, style attributes, words listed under
  `avoid`, or component copies whose structure or words differ. Screens edited outside the app are
  reported on the Screens page and by `check_screens`.
- There is no login, so anyone who can open the app can change the system.
- When it is first created, the system takes the design of the existing projects. The optional
  setting `SEED_PROJECT` names the one that wins when they differ.

## V1

### Project
- Create a new project or open one made by MAP. In the Kubernetes deployment a project is a named
  folder in the data volume. The layout is in [review.md](review.md#output-format).
- A new project has `index.html`, one feature, the design system, and a `README.md` with rules for
  agents. The layout is in [review.md](review.md#output-format).
- Projects of earlier releases are moved to this layout by themselves: screens become feature
  folders, modal screens become modal components, and what clicks did becomes real JavaScript.

### Screens

- A screen is a feature: `features/<name>/` with its HTML, CSS and JS. The list shows every one; its
  menu renames it. Screens are added and deleted by asking an agent (`create_screen`, `delete_screen`),
  not in the app.
- Links to the tokens, base styles and the components a page uses are added by the server.
- Links between features are ordinary relative links, so they work from `index.html` too.

### Editor

- Preview only, no code view. It reloads when files change, not when a comment is added.
- The preview runs the project's JavaScript. "Annotate" (C, Esc to stop) catches the events
  instead, so that a click selects an element and triggers nothing; the one under the pointer is
  framed first. It sits with Freeze, Reload and "Show hidden blocks" in a floating toolbar.
- Desktop, tablet and mobile are nested bars above the preview.
- A download button, in the row with the Screens and History tabs, saves the project as a zip,
  without `map.json`.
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
- One comment box. A comment is about the selected element, a step, or with nothing selected the
  whole screen. New screens are asked for there too.
- An element made by JavaScript is found again by its static parent, `data-map-item` and
  `data-map-key`. Without a key it is found by position and text and marked "may be inaccurate"; one
  that is not on screen is flagged, never attached to another element.
- Pointing at more places needs no symbol: once something is written, clicking an element puts
  `[1 <label>]` at the cursor and marks the element ① on screen. The prompt says which element each one
  is. The list under the box shows them; hovering frames the element and ✕ removes it.
- A comment is sent as it is added; there is no review step. It shows one of three states:
  **waiting** (等待抓取), **taken** (已抓取, as soon as an agent fetches it with `get_prompt` or its
  text is copied) and **implemented** (已實作: an element on its screen got the comment's
  `data-map-rev` in a later save; for a component, the component has a newer version). One that is
  not implemented stays beside the screen. A taken one can be sent again (再送一次). A card has icons to show, send again and delete (after a
  confirmation); a comment is not edited, but deleted and written anew. Agents have no
  tool to set a state.
- MCP cannot wake an idle agent. The page offers a `/loop` command that makes Claude Code look every
  5 minutes while it is open, and do all it finds.
- An agent at work is told once, with the result of its next call, that comments were added. It
  is to ask the user whether to do them before taking its next step.


### Saves
- The project is saved on every change, out of sight: it is how the files a message changed are
  known, and an agent can bring an earlier save back (`restore_version`). There is no version history
  page for projects.

### Statistics
- When agents worked on the open project: the number of messages, tool calls and files changed, then
  column charts (Recharts) of tool calls and of files changed, by date or by time of day, in the browser's
  local time. A file counts once in each column. The same numbers are in a table below.
- Which tools were called how often, and which files were changed most often (one for each call
  that changed it; the 10 most, the rest in a list).
- Laid out as one board that fits the window: the totals, the two rankings side by side, then the
  two charts over time.
- Counted from every record of the project (`get_activity`), so only what agents did through MCP.

### System history

- Versions are listed on the left. Choosing one shows, on the right, its changed lines in
  tokens.yaml, terminology.yaml, the component styles and components (`get_system_diff`).

### Terminology
- `terminology.yaml` lists the words screens use, per language, and words to avoid.
- Agents read it through MCP, and prompts tell them to follow it.

### Languages
- The app is available in English and Traditional Chinese.

### Components

- A component is a folder, `components/<name>/`: a demo page that opens on its own, CSS and JS. The
  demo page declares variants (`<section data-variant>`), when to use it and states of its own.
- Pages hold copies of the markup, marked with the name and `data-map-component-version`, and link
  the component's CSS and JS. `insert_component` gives each copy its own `id`, so copies do not act
  on each other. Built in: button, tab, field, card, table and modal; every modal
  uses the modal component.
- Design system › Components shows a tree of components and variants with search, and one variant
  in its own frame, on a dotted background that tells the component from the page. It is annotated exactly like a screen: the same floating toolbar (Annotate,
  Freeze, Reload), width bars, shortcut keys and comment box. There are no state buttons: a state is
  reached by using the component and freezing it. Each variant has its own link.

### Agents (MCP)

Context (`get_context`, `update_brief`), projects and files
(`list_projects`, `create_project`, `import_project`,
`list_files`, `read_file`, `update_file`, `delete_file`, `upload_asset`), screens and the guide
(`create_screen`, `set_start`, `get_map`, `add_interaction`, `update_interaction`,
`delete_interaction`), the token, terminology and component operations, `check_screens`, the design
system versions, and the review operations in the review spec. Deleting a project is not offered to
agents.

`import_project` uploads the split files and the map in one call. Problems with the map and with
keys are returned as warnings; a path outside the project or an existing design system file
refuses the whole import. Components it does not have yet join the design system.

### Shared with Review
Element IDs, file storage, download and safety rules follow [review.md](review.md).
