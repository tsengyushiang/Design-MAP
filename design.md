# Design: Feature Spec

Goal: create working screens that share tokens and components, ready to deliver. Design was built first, then
[Review](review.md).

## Areas

The header switches between two areas, each with its own plain row of tabs.

- **Projects** (專案): Screens, Design (its copy of the tokens and terminology, its copies of the
  components, and those it made itself), Spec, Statistics.
- **Design system** (設計規範): one page without tabs. It needs no project. Its list starts with the
  tokens (a specimen sheet) and the terminology, then the components, one variant at a time. All are
  looked at and commented on the same way; a comment on tokens or terminology shows as implemented
  once that file changed.

The address names the project (`#p/<project>/screens`): a copied address opens the same project, and
each browser tab keeps its own, so people do not move each other's view.

"New project" is in the project menu; it leads to the start page, with no project in view, and only
making (or choosing) one enters it. The project menu switches projects, on that page
too. Deleting the open one, with its screens and comments, is the last button of the project tabs, after a
confirmation in the app's own window, as deleting a comment does.

Agents do not try their changes out in a browser: they fix the warnings and the user checks the
result. In the column beside a screen, the message being worked on stays on top (a long one folded),
then the comments an agent has taken, then those still waiting. Done ones show in the history.

The app is for looking and commenting: only agents change what a project or the design system holds.
People review and ask; agents make the changes to screens. There are no buttons to add screens, to set
what a click does, to place components or to edit an element: those are asked for in a comment.

## Screens page

Three columns: where to look, the screen, and what happened. On the design system the right
column tells only what was done to the system, from every project: the calls that changed it or
took its comments, and the messages they came from. A message names what changed of it
(components by name, tokens, terminology). Narrower windows narrow the side
columns, and under 900px the right one goes below the screen, with the comment box beside the history. The lists on the left of screens,
design and specification look alike.

- **Left:** the screens, in folders that fold when a screen names one (`<meta name="map:group"
  content="會員/訂單">`, written by agents). The map only records: it drives
  nothing.
- **Middle:** the screen, as tall as the window, running its own JavaScript. What it stores
  (`localStorage`) carries over to the other screens, so that states made of data, such as a filled
  cart, are reached by using the screens. Reload starts over with nothing stored.
- **Right:** what matters now. At the top the last thing an agent did and how long ago (green for a
  minute; the server sees only tool calls, so not when an agent is thinking or done), with a
  button that opens a window: the history (every message typed to agents with the files
  it changed, and implemented comments, in one line of time, newest first: a comment stands where it was
  taken). The same minute puts ● before the browser tab's
  title and a green dot on its icon, for the open project. Below, the message being worked on (執行中), which
  stays as the last one. The server cannot tell when an agent is done, so the agent says
  it (`report_done`, with one line of what was done in the user's language): the line and the message
  then show 完成 and that line, also in the history. A later call for the message, as to fix a
  warning, keeps the line on the message and shows as work only while it is fresh. The message shows
  the comments it carried out, marked 已實作. A message
  names what it changed by the titles of screens and specification pages; file names are folded
  away. Without that report, after a
  minute without a call it says it waits for the next step, and after three how long there has been
  no activity; then and the comments not yet implemented; then the comment box.
- **Mark interactions** (標示互動), in the screen's toolbar, frames every element of the screen that
  has a step in `map.json`, so that what can be done there is seen at once; pointing at a frame says
  what the step does. No steps are listed. Elements in hidden blocks and dialogs are framed once they
  show: by using the screen, or with "show hidden blocks". A comment about a step (made through MCP,
  or earlier) is shown and located like any other.

The page follows what happens on the server by itself, and connects again after the server was away.

## Context

So that a project can be picked up again, by the same person or someone else.

- The unit is one message a person typed to an agent. The server only sees tool calls, so every
  call carries the message: `prompt`, word for word, or the short `turn` id that the result of a
  call with `prompt` gave, so that the message is written only once. A call with neither, or with a
  turn the server does not know (it forgets them on a restart), is refused. Calls in a row with the
  same turn are one record. A message sent again with its words, not its turn, joins the record only
  while it is unfinished: within ten minutes, or two hours when nothing else was done since. After
  `report_done`, or later than that, the same words are a new record.
- A short answer ("好") says nothing alone, so `prompt` also goes with `replyingTo`: what the agent
  had said that the message answers, or an empty string. It is shown above the message, in the
  history window and in `get_context`. The same words answering something else are a new record.
- A record holds the message and what the server saw: every tool call with what it was about, and
  the files changed. The words are as the agent passed them on.
- The copies of the design system that a new project is given are not listed.
- It appears on the Screens page with the first call and grows with each one. A dot marks the
  screens and specification pages changed since the app was loaded and not opened since. A failed call that is newer than the last successful one takes its
  place in the activity line. A call with an unknown turn is not kept as a failure.
- `get_context` returns the screens by folder with their titles, the pages of the specification (in a large one the index, the pages lately
  changed and how many more each folder has), the last three messages (long ones cut
  short), the five before them in a line each, and the files of the latest one that changed any.
- Kept in `.map/` (`prompts.json`), so it is not part of downloads. There is no
  login: anyone who can open the app can read what was typed.
- Every tool call names its project (`project`), so what the app shows never decides what an agent
  changes; an agent that was not told which one asks. The prompt made from comments starts with
  the project's name; otherwise the user says it.
- Agents working at the same time each keep one record per message, wherever it is among the
  others; the one with the newest call is last.
- A whole file is not written over what someone else changed: the server remembers which version
  each message last read or wrote and refuses `update_file` (and the other whole-file writes) on a
  newer one, until it is read again. `edit_file` goes through when its parts still match.

## Project spec

- HTML pages in `spec/`, finely divided: an index, one page for each screen and one for each topic,
  in folders by subject, which the list shows as a tree that folds.
  They link to each other and to the screens with relative addresses.
- Agents write them, in the same change as the screens: the rules of the project and the text of the
  comments say so. `check_screens` reports a screen no page links to and a link that leads nowhere,
  and renaming a screen carries the links.
- In the app (專案規格 tab) people do not edit them: the list of pages on the left, the page on the
  right, where its links work, and the same side column as on screens for comments on a page or a
  part of it. The download holds the same files, readable without MAP.
- A page may link to a screen that is not made yet. That is no broken link: the list marks the page
  未製作 until the screen exists. Whether to write the specification first is up to the user.
- The design system's rules for pages (styles, terminology) do not apply to them.

## Freezing a state

Hover, focus and opened menus vanish when the pointer leaves to write a comment. F (or F2 while
typing, or the button) freezes what is on screen: the states of the elements under the pointer and
with focus are held, events that would close things are held back, and timers and animations wait.
The screen says "Frozen"; Escape releases. A comment keeps the clicks that led there and what was
held, and "Show" does them again.

## App style

The header shows the logo, not the name: a framed element with a comment pinned to its corner and a
prompt inside (`src/features/shell/Logo.tsx`, also the tab icon). The browser tab is titled with the
open project, or the design system, followed by the app name. The project menu shows the name of
the open one alone.

The interface explains itself once and then stays out of the way: no title bar or standing
instructions on a page. What a control does is its tooltip; an empty list says so in one line.

The app itself follows Tailwind conventions in plain CSS (no Tailwind package): slate neutrals, one
violet accent, buttons ranked primary, secondary, ghost and danger, each with hover, active, focus
and disabled states. The variables are in `src/styles/theme.css` and start with `--ui-`, so they
never meet the design tokens of the user.

## Design system

Tokens, terminology, base styles (`styles/base.css`), components and fonts are one store, `.system`
in the data folder, shared by the app. **A project takes a copy of it** and is built, previewed,
checked and downloaded with that copy, so a change to the system touches no project by itself.

- A new project is given the system as it is. `sync_design_system` gives a project the system
  again, when the user asks an agent for it: tokens, terminology, base styles, fonts and the
  system's components are overwritten, the copies on pages follow, and it answers with what changed
  and what is now wrong. It cannot be undone.
- A project's Design tab names what the system has that the project has not synced yet: new,
  changed and removed components, tokens, terms, fonts and base styles. It never syncs by itself.
  The message that synced names what it brought in the same words. The same tab names the screens
  and specification pages that still show a word to avoid, until they are changed.
- A change to the system takes effect at once: there is no step where a person saves or approves it.
- Agents change a component by exact parts of its HTML, CSS or JS (`update_component` with
  `edits`) and read only the parts they ask for.
- A project's `index.html` lists the screens by title in the order the app does, in the language
  of the screens.
- `create_screen` takes the HTML, CSS and JS of the new screen, or makes it from a template.
- To save round trips, `create_project` (and `get_context` with `kit`) returns token values,
  components, terminology and files; `add_interaction` takes several steps and repeated items at
  once and `update_token` several tokens; reads with scope `system`, and changes of the system, need no project: those are recorded with
  the system and shown on its pages.
- A project also has **components of its own**, for UI it uses often, on its own Design tab.
  They are kept in `project-components/`, apart from the system's copies in `components/`. Agents
  make them (`create_component`, or `import_project`), they change with their pages, and a sync
  leaves them alone. When the system later has the same name, the project's own stays.
  `create_component` with scope `system` adds to the system instead.
- A project's Design tab lists both what it made and its copies of the system's, each with how
  often its screens use it: copies the server put there, and markup written with the component's
  outermost class. A copy of a system component is only looked at there; it is commented on and
  changed in the design system, whose own pages count nothing.
- A page holds the markup itself, not a reference to it, and links the component's CSS and JS.
  Only copies put by `insert_component` are rewritten when the component's markup changes.
- `delete_component` removes one. Deleting from the system leaves projects alone; at their next
  sync it goes, or, where a screen still uses it, stays as the project's own.
- Agents cannot write the system's files in a project; `styles/base.css` written with
  `update_file` changes the system.
- Agents cannot write a page that breaks the project's copy: `<style>`, style attributes, words
  listed under `avoid` (not where it is only part of an approved word), or component copies whose structure or words differ. Screens edited outside
  the app are reported on the Screens page and by `check_screens`. That and a sync also report words
  to avoid on specification pages, with the file.
- Links take `--color-primary` in the base styles. A system whose base styles do not style links is
  given that rule when the server starts; projects get it with their next sync.
- There is no login, so anyone who can open the app can change the system.
- When it is first created, the system takes the design of the existing projects; the optional
  setting `SEED_PROJECT` names the one that wins when they differ. Projects of earlier releases,
  which followed the system, are given their copy when the server starts.

## V1

### Project
- Create a new project or open one made by MAP. In the Kubernetes deployment a project is a named
  folder in the data volume. The layout is in [review.md](review.md#output-format).
- A new project has `index.html`, one feature, the design system, and a `README.md` with rules for
  agents. The layout is in [review.md](review.md#output-format).
- Projects of earlier releases are moved to this layout by themselves: screens become feature
  folders, modal screens become modal components, and what clicks did becomes real JavaScript.

### Screens

- A screen is a feature: `features/<name>/` with its HTML, CSS and JS. The list shows every one. Screens
  are added, renamed and deleted by asking an agent (`create_screen`, `rename_screen`,
  `delete_screen`), not in the app. A screen renamed while it is looked at stays shown, and the call
  answers with the files it changed and any specification page still under the old name. The list names screens by their page titles (the id is the tooltip) and follows the links from
  the start: the screens and folders reached first come first. A project opens on the overview ("總覽"), its first tab,
  with its own address: the folders as rows of cards, with arrows where links lead onwards (none
  back, none twice; from one row to the next by the left side). The arrows
  are bare lines; pointing at or focusing a card picks out the ones to and from it, fades the rest
  and says the steps at the cards at their other ends. A screen the specification tells of but is
  not made is dashed and named by the words linking to it. The map stays on the
  left; on the right is the screen of the card picked (the start screen before one is), to be used,
  with its page of the specification below it, each scrolling on its own, either alone where there
  is no other. The picked card stands out, is scrolled into sight and keeps its arrows told while no
  other is pointed at; links followed on the right pick the screen they lead to, as does a page of the specification
  about one screen; an index or a topic page leaves the pick as it is. The preview has
  "mark interactions", as on the screens tab, and a button to that tab, where comments are made.
  Under 900px the preview goes below the map. The
  map is dragged by its background or moved by the wheel, and zoomed around the pointer with Ctrl and
  the wheel or by pinching; "全覽" brings the whole of it into sight, and it stays as left until then. The dividers, between
  map and preview and between screen and specification, are dragged or moved with the arrow keys,
  and the browser remembers where they are. The screens tab keeps the screen looked at last. Folders of the list fold and stay so, show how many
  of their screens changed. `get_map` can be asked for one
  screen or group. A step on a
  repeated item names which one, by the item's heading or first words.
- Links to the tokens, base styles and the components a page uses are added by the server.
- Links between features are ordinary relative links, so they work from `index.html` too.

### Editor

- Preview only, no code view. It reloads when what the page shown is made of changes (its feature
  folder, or its specification page, and the shared styles, components and assets), not when other
  files do or a comment is added. It stays where it was scrolled to.
- The preview runs the project's JavaScript. "Annotate" (C, Esc to stop) catches the events
  instead, so that a click selects an element and triggers nothing; the one under the pointer is
  framed first. It sits with Freeze, Reload and "Show hidden blocks" in a floating toolbar under the
  preview.
- Desktop, tablet and mobile are nested bars above the preview, narrower for a narrower screen but
  always readable, not to scale.
- Share (an icon at the right of the project tabs) opens a window with the download and a link
  (`#share/<project>`, whose page is still to be made). The download saves the project as a zip,
  without `map.json`.
- Beside Share, "Export the whole project" saves one `.designmap` file that can be imported again, with
  or without messages and statistics ([review.md](review.md#export-and-import)).
- No drag-and-drop canvas: screens are built by agents.

### Tokens
- Tokens are kept as YAML in `styles/tokens.yaml`, which only agents write; the app shows them.
  `tokens.css` is generated from it.
- A token may say when to use it: `primary: { value: "#2563eb", description: Main actions }`, or the same
  on two lines. The short form `primary: "#2563eb"` stays valid. Agents read the descriptions
  (`list_tokens`) before choosing; `add_token` and `update_token` take one and updates keep it.
- The tokens sheet shows only tokens: swatches, type specimens, spacing bars, radius boxes and
  shadows, each with its name, value and description.
- Fonts are uploaded by agents (`upload_asset`).


### Comments
- One comment box. A comment is about the selected element or with nothing selected the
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
  `data-map-rev` and is not as it was when asked; for a component, the component has a newer version
  or a design token its style uses has another value). Waiting is amber, taken blue and implemented
  green, its card greyed. One that is
  not implemented stays beside the screen. A taken one can be sent again (再送一次). A card has icons to show, send again and delete (after a
  confirmation); a comment is not edited, but deleted and written anew. Agents have no
  tool to set a state.
- A comment still waiting after a minute says so under the box, asking the person to tell their
  agent to fetch it.
- MCP cannot wake an idle agent. The page offers a `/loop` command that makes Claude Code look every
  5 minutes while it is open, and do all it finds.
- An agent at work is told once, with the result of its next call, that comments were added. It
  is to ask the user whether to do them before taking its next step.


### No history
- Neither projects nor the design system keep earlier states, to save space: there is no version
  list, comparison or restore, and no change can be undone. Downloading a project keeps a copy.
- What a call changed is told by looking at the files before and after it. What earlier releases
  had saved is deleted when the server starts.

### Statistics
- Time is chosen first, at the top: all of it, or one date or hour of the day (browser's local time),
  picked in a column chart (Recharts) of tool calls; the latest is chosen to begin with. Everything
  below, and the listed messages, is about that time: the numbers of messages, tool calls
  and files changed, the rankings and the failures.
- Which tools were called how often, grouped by what they work on, and which files were changed
  most often (one for each call that changed it), under their folders. Both are trees with a bar on
  every row; a group or folder adds up what is under it and can be folded.
- Laid out as one board: the choice of time, the totals, then the two rankings side by side.
- Failed calls of agents, also those refused for their arguments: tool, target, how often, the
  error and the message; clicking one lists its message. They are not
  among the calls anything else counts. Only the tool, the target, the time, the error (300
  characters) and the message are kept (`.map/failures.json`, the latest 200), with the project the
  call named, else the open one. Without a failure the card is not shown.
- Tools never called in the project are listed, to show which are of no use: first those no
  project ever called, with their 0 (the title counts these), then, faded, those other projects
  did call, with how often; hovering one names the projects (`get_other_tool_use`).
  `list_projects` is left out: it belongs to no project and is not recorded.
- Clicking a row (a tool, a group, a file or a folder) or a failure lists beside the board the messages that led to
  it, the newest first, each shown as on the Screens page: what it answered, the files it changed and
  every tool it called. With a date or hour
  chosen, its messages are listed without a pick. Over all time there is no list without one;
  picking again or ✕ lets it go.
- Counted from every record of the project (`get_activity`), so only what agents did through MCP.

### Terminology
- `terminology.yaml` lists the words screens use, per language, and words to avoid.
- Agents read it through MCP, and prompts tell them to follow it.

### Languages
- The app is available in English and Traditional Chinese.

### Components

- A component is a folder, `components/<name>/` (of the design system, and a project's copy of it) or
  `project-components/<name>/` (made by the project): a demo page that opens on its own, CSS and JS. The
  demo page declares variants (`<section data-variant>`), when to use it and states of its own.
- Pages hold copies of the markup, marked with the name and `data-map-component-version`, and link
  the component's CSS and JS. `insert_component` gives each copy its own `id`, so copies do not act
  on each other. Built in: button, tab, field, card, table and modal; every modal
  uses the modal component.
- Design system › Components, and a project's Design tab, show a tree of components and variants (in a project, what it made and what the
  design system gave it are two tabs), and one variant
  in its own frame, on a dotted background that tells the component from the page. One line above it
gives the name, when to use it and, in a project, how often it is used; its class names are the
name's tooltip. It is annotated exactly like a screen: the same floating toolbar (Annotate,
  Freeze, Reload), width bars, shortcut keys and comment box, and the same right column: what agents
  are doing, the history window, the comments still to do, and the `/loop` command. There are no state buttons: a state is
  reached by using the component and freezing it. Each variant has its own link.

### Agents (MCP)

Context (`get_context`), projects and files
(`list_projects`, `create_project`, `import_project`,
`list_files`, `read_file`, `update_file`, `edit_file`, `delete_file`, `upload_asset`), screens and the guide
(`create_screen`, `rename_screen`, `delete_screen`, `set_start`, `get_map`, `add_interaction`, `update_interaction`,
`delete_interaction`), the token, terminology and component operations, `check_screens`,
`sync_design_system`, and the review operations in the review spec. Deleting a project is not offered to
agents.

`import_project` uploads the split files and the map in one call. Problems with the map and with
keys are returned as warnings; a path outside the project or an existing design system file
refuses the whole import. Components it does not have yet, under `project-components/<name>/`, become
the project's own.

### Shared with Review
Element IDs, file storage, download and safety rules follow [review.md](review.md).
