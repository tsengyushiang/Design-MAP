# Design: Feature Spec

Goal: create working screens that share tokens and components, ready to deliver. Design was built first, then
[Review](review.md).

## Areas

The header switches between two areas, each with its own plain row of tabs.

- **Projects** (專案): Overview, Screens, Design (its copy of the tokens and terminology, its copies of the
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
Another project is then opened by itself. Deleting and importing are offered only where projects
are folders of the data volume.

The language menu (English, 繁體中文) is at the right of the header; the first visit follows the
browser's language, and the choice is remembered. A refused action shows a banner that can be closed,
a done one a short notice. Leaving or reloading the tab with a comment half written asks first.

Agents do not try their changes out in a browser: they fix the warnings and the user checks the
result. In the side panel, the message being worked on stays on top (long messages and comments folded),
then the comments an agent has taken, then those still waiting. Done ones show in the history.

The app is for looking and commenting: only agents change what a project or the design system holds.
People review and ask; agents make the changes to screens. There are no buttons to add screens, to set
what a click does, to place components or to edit an element: those are asked for in a comment.

## Screens page

Three columns: where to look, the screen, and the side panel of what happened, which starts closed (see
Comments). On the design system the panel
tells only what was done to the system, from every project: the calls that changed it or
took its comments, and the messages they came from. A message names what changed of it
(components by name, tokens, terminology). Narrower windows narrow the side
columns, and under 900px the right one goes below the screen. The lists on the left of screens,
design and specification look alike.

- **Left:** the screens, in folders that fold when a screen names one (`<meta name="map:group"
  content="會員/訂單">`, written by agents). The map only records: it drives
  nothing.
- **Middle:** the screen, as tall as the window, running its own JavaScript. What it stores
  (`localStorage`) carries over to the other screens, so that states made of data, such as a filled
  cart, are reached by using the screens. Reload starts over with nothing stored. `sessionStorage` is kept the
  same way.
- **Right:** what matters now, when the panel is open. At the top the last thing an agent did and how long ago (green for a
  minute; the server sees only tool calls, so not when an agent is thinking or done), with a
  button that opens a window: the history (every message typed to agents with the files
  it changed, and implemented comments, in one line of time, newest first: a comment stands where it was
  taken). The same minute puts ● before the browser tab's
  title and a green dot on its icon, for the open project. Below, the message being worked on (執行中), which
  stays as the last one. The server cannot tell when an agent is done, so the agent says
  it (`report_done`, with one line of what was done in the user's language): the line and the message
  then show 完成 and that line, also in the history. A later call for the message, as to fix a
  warning, keeps the line on the message and shows as work only while it is fresh. A message that
  asks for several separate pieces of work is reported after each one (`more: true`): that does not
  show 完成, and the message lists its parts, newest first and folded, each with its line, the pages
  it changed and its calls (尚未回報 for what no report covers yet). The message shows
  the comments it carried out, marked 已實作. A message
  names what it changed by the titles of screens and specification pages; file names are folded
  away. Without that report, after a
  minute without a call it says it waits for the next step, and after three how long there has been
  no activity. Then the comments not yet implemented, and at the foot the ways to copy them.
- The list also shows each screen's number of comments not yet implemented, ⚠ on one that does not
  follow the design system (the reasons unfold above the preview), and the id beside a title that two
  screens share. A new project with one screen and no comment or message shows the next steps beside
  it, with "do not show again". History lists the latest 100 messages, also on the design system.
- **Mark interactions** (標示互動), at the top right of the preview, frames every element of the screen that
  has a step in `map.json`, so that what can be done there is seen at once; pointing at a frame says
  what the step does. Each frame carries a letter (A, B, C… per screen, then AA), and the overview
  writes the same letters, without words, on the cards the screen shown leads to, back links
  included; pointing at them
  says the step. A step's notes are told with it. Marking is on at first beside the overview, and turned off it takes the letters on
  the cards with it. Frames and letters have the overview's
  accent colour and follow what scrolls; an element under something else, as a fixed bar, has no
  letter until it is in sight. No steps are listed. Elements in hidden blocks and dialogs are framed once they
  show: by using the screen, or in a declared state. A comment that names a step (from an earlier
  release) is shown and located like any other.

The page follows what happens on the server by itself, and connects again after the server was away.

## Context

So that a project can be picked up again, by the same person or someone else.

- The unit is one message a person typed to an agent. The server only sees tool calls, so every
  call carries the message: `prompt`, word for word, or the short `turn` id that the result of a
  call with `prompt` gave, so that the message is written only once. A call with neither, or with a
  turn the server does not know (it forgets them on a restart), is refused. Calls in a row with the
  same turn are one record. A message sent again with its words, not its turn, joins the record only
  while it is unfinished: within ten minutes, or two hours when nothing else was done since. After
  `report_done`, or later than that, the same words are a new record. A report with `more: true`
  ends a part, not the message: the record and its turn stay, and `最近變更` still compares with how
  the screens were before the message. Of each part the latest 300 calls are kept; the files of a
  record are all kept.
- So that work is not lost with the platform, the answer to `report_done` for a project asks the
  agent to save its export (`.designmap`) in `design-map-backups/` of the directory it was started in, when
  the piece changed the project. The platform does not write there, and an agent that cannot run
  commands saves nothing. Importing the file brings the project back.
- A short answer ("好") says nothing alone, so `prompt` also goes with `replyingTo`: what the agent
  had said that the message answers, or an empty string. It is shown above the message, in the
  history window and in `get_context`. The same words answering something else are a new record.
- A record holds the message and what the server saw: every tool call with what it was about, and
  the files changed. The words are as the agent passed them on.
- The copies of the design system that a new project is given are not listed.
- It appears on the Screens page with the first call and grows with each one. A dot marks the
  screens and specification pages changed since the app was loaded and not opened since. A failed call that is newer than the last successful one takes its
  place in the activity line, with the reason under it, and every failed call is listed with its
  reason among the calls of its message (a message of which nothing succeeded is shown too). Stored
  apart, so that nothing counts them. A call with an unknown turn is not kept as a failure. The
  overview shows the same line, with the history, as a chip over the top left of the map. The next
  steps for a new project are shown only until there is a message.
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
  and renaming a screen carries the links. The list shows each page's changed dot and number of comments
  not yet implemented. A link to a screen shows it in place, to be used only: no annotating and no
  comments until a page is picked in the list. The tab opens on the first page.
- In the app (專案規格 tab) people do not edit them: the list of pages on the left, the page on the
  right, where its links work, and comments on a page or a part of it, made the same way as on
  screens. The download holds the same files, readable without MAP.
- A page may link to a screen that is not made yet. That is no broken link: the list marks the page
  未製作 until the screen exists. Whether to write the specification first is up to the user.
- The design system's rules for pages (styles, terminology) do not apply to them, except that words
  to avoid are warned of (never refused).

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
  and specification pages that still show a word to avoid, with the word to use on hover, until they are changed.
- A change to the system takes effect at once: there is no step where a person saves or approves it.
- Agents change a component by exact parts of its HTML, CSS or JS (`update_component` with
  `edits`) and read only the parts they ask for.
- A project's `index.html` lists the screens by title in the order the app does, in the language
  of the screens. An `index.html` written by hand is never written over.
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
  changed in the design system, whose own pages count nothing. In place of the tools to comment it has
  a link there. While a project has no component of its own, its tab takes a comment
  asking for one. The tree shows each component's number of comments not yet implemented.
- A page holds the markup itself, not a reference to it, and links the component's CSS and JS.
  Only copies put by `insert_component` are rewritten when the component's markup changes.
- `delete_component` removes one. One the project made is refused while a screen uses it; its
  comments go with it. Deleting from the system leaves projects alone; at their next
  sync it goes, or, where a screen still uses it, stays as the project's own.
- Agents cannot write the system's files in a project; `styles/base.css` written with
  `update_file` changes the system.
- Agents cannot write a page that breaks the project's copy: `<style>`, style attributes, words
  listed under `avoid` (not where it is only part of an approved word), or component copies whose structure or words differ. Screens edited outside
  the app are reported on the Screens page and by `check_screens`. That and a sync also report words
  to avoid on specification pages, with the file. A word to avoid written in Chinese or Japanese is
  found anywhere in a text, others as whole words whatever the case; inside a longer approved word it
  does not count.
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
- A new project has `index.html`, one feature, `spec/index.html`, the design system, and a `README.md` with rules for
  agents. The layout is in [review.md](review.md#output-format).
- The rules in that README stay current: they lie between two marks, and opening or syncing a
  project (and every start, for all projects) writes them anew. What a project adds goes after the
  end mark and stays. A README of an earlier release gets the marks, keeping what was added to it,
  and keeps rules that were changed by hand below the current ones. One written from scratch is
  left alone.
- Projects of earlier releases are moved to this layout by themselves: screens become feature
  folders, modal screens become modal components, and what clicks did becomes real JavaScript.
- A project name has no slash or backslash and does not start with a dot; the folder of a name in
  use is refused.

### Screens

- A screen is a feature: `features/<name>/` with its HTML, CSS and JS. The list shows every one. Screens
  are added, renamed and deleted by asking an agent (`create_screen`, `rename_screen`,
  `delete_screen`), not in the app. A screen name is letters, digits, spaces, `-` and `_`, at most
  61, and unused. Renaming carries steps and comments along; deleting removes the screen's files,
  steps and comments, and the last screen cannot be deleted. `set_start` picks the screen the order
  starts from. A screen renamed while it is looked at stays shown, and the call
  answers with the files it changed and any specification page still under the old name. The list names screens by their page titles (the id is the tooltip) and follows the links from
  the start: the screens and folders reached first come first. A project opens on the overview ("總覽"), its first tab,
  with its own address: the folders as rows of cards, with arrows where links lead onwards (none
  back, none twice; from one row to the next by the left side). The arrows
  are bare lines; pointing at or focusing a card picks out the ones to and from it, fades the rest
and writes, on the cards the picked screen leads to, the letters of its steps. A screen the specification tells of but is
  not made is dashed and named by the words linking to it. The map stays on the
  left; on the right is the screen of the card picked (the start screen before one is), to be used,
  with its page of the specification below it, each scrolling on its own, either alone where there
  is no other. The picked card stands out, is scrolled into sight and keeps its arrows told while no
  other is pointed at; links followed on the right pick the screen they lead to, as does a page of the specification
  about one screen; an index or a topic page leaves the pick as it is. The preview has
  the same switches at its top right as on the screens tab ("mark interactions", …), and a button
  to that tab, where comments are made. A comment clicked in the history of the chip over the map
  opens its screen there.
  Under 900px the preview goes below the map. The
  map is dragged by its background or moved by the wheel, and zoomed around the pointer with Ctrl and
  the wheel or by pinching; "全覽" brings the whole of it into sight, and it stays so as its pane changes size, until it is dragged
  or zoomed again. The dividers, between
  map and preview and between screen and specification, are dragged or moved with the arrow keys,
  and the browser remembers where they are, apart for the stacked layout. The screens tab keeps the screen looked at last. Going from one screen to another is a
  step of its own in the browser history, so Back and Forward move between screens. Folders of the list fold and stay so, show how many
  of their screens changed. `get_map` can be asked for one
  screen or group. A group includes its subfolders, and the steps of other screens that lead
  into what was asked come along. Unless a screen is named or `detail` is set, it tells an agent each
  step in one line. A step on a
  repeated item names which one, by the item's heading or first words.
- Links to the tokens, base styles and the components a page uses are added by the server. Links
  to shared files that are gone are removed.
- Links between features are ordinary relative links, so they work from `index.html` too.

### Editor

- Preview only, no code view. It reloads when what the page shown is made of changes (its feature
  folder, or its specification page, and the shared styles, components and assets), not when other
  files do or a comment is added. It stays where it was scrolled to.
- The preview runs the project's JavaScript. "Annotate" (C, Esc to stop) catches the events
  instead, so that a click selects an element and triggers nothing; the one under the pointer is
  framed first. It sits with Freeze, page comment and Reload, which act on the page, in a floating toolbar
  under the preview; Annotate and Freeze show their keys (C, F). What is only shown on it (mark interactions, mark components, screen states)
  is a group of small switches with counts at the top right of the preview, everywhere they exist.
  What starts hidden is seen through declared states; there is no list of hidden blocks.
  A screen can declare states (`set_states`, kept in `map.json`; the list replaces the earlier one and
  the result names what went, `mode: "merge"` replaces by name and adds, `remove` drops by name): a name each, with the elements
  clicked or typed into (`{fill, value}`) from a fresh page, in order, and those then hidden or shown.
  A state can also give sample data, `storage: {key: value}` (at most 4000 characters), and a `hash`
  the page is opened with. With `storage` the page reads that and nothing else from `localStorage`
  and `sessionStorage`, and what it stores is not kept or seen by another screen or state.
  「全部狀態」 lays the screen as it starts and each state side by side as phones; a click opens
  one. A state is marked when it renders differently than before the last message that changed how
  screens show, whichever file did it (also shared styles and components): position, text and looks
  of what is on the page are compared, and changed images and fonts by name. A marked one can be
  flipped to 「改動前」 and back. A state that message declared, and every state of a screen it made,
  is marked without a before. For this only the files that message changed are kept, as they were
  (`.map/before/`, replaced by the next such message, left out of downloads); nothing is restored
  from them.
  When there is such a message, 「上次改動」 heads the list of screens. It lists every screen and state
  of the project that renders differently since, screens without declared states too, by the same
  comparison (made by the server's browser, so it takes some seconds and differs where the fonts
  do); a click opens that screen in that state. What did not change is only counted, and nothing is
  shown side by side.
  The list is headed by the message's time and what its agent reported done. Screens are in the
  order of the list of screens, their states indented below; a screen the message made is marked
  「新畫面」 once. A state it declared on an older screen is 「新增」 when it shows something the screen
  did not have, else 「新狀態」. On an opened entry, the elements that render differently are framed
  (new ones, those whose words or looks changed, and what held a removed one; where only places
  differ, those that moved) and the first is scrolled into view. A declared state is compared with
  the same clicks on the page as it was, so that what CSS or a script changed is found too. Above
  the preview a bar says 「上次改動 3/11」 with previous, next and back to the list, until a screen is
  chosen elsewhere or a file changes; entries opened are ticked. The menu lists the screen's states, and the button names the one shown. A state is reached anew at every load; a comment
  keeps its name, and showing the comment brings the state back.
- Mobile, tablet and desktop are three icon buttons at the top left of the preview, in the row of the
  switches; their tooltips name the device and its width (390, 768, 1440).
- Share (an icon at the right of the project tabs) opens a window with the download and a link
  (`#share/<project>`, whose page is still to be made). The download saves the project as a zip for
  developers: its files and `map.json`, `steps.html` (each screen's steps with the app's letters,
  what is done (icons by their label), the window a step is in, the element's `data-map-key`, what
  happens and notes, linked from `index.html`; `map.json` gets the same letters and keys) and,
  in place of the rules for agents, a `README.md` about the folder. Both are written in the screens'
  language, only in the zip; importing a downloaded folder leaves them out. A README someone wrote
  is kept, and a project's own `steps.html` keeps its name: the added page is then
  `interaction-steps.html`. `map.json` is listed only when there is one.
- Beside Share, "Export the whole project" saves one `.designmap` file that can be imported again, with
  or without messages and statistics ([review.md](review.md#export-and-import)).
- No drag-and-drop canvas: screens are built by agents.

### Tokens
- Tokens are kept as YAML in `styles/tokens.yaml`, which only agents write; the app shows them.
  `tokens.css` is generated from it.
- A token may say when to use it: `primary: { value: "#2563eb", description: Main actions }`, or the same
  on two lines. The short form `primary: "#2563eb"` stays valid. Agents read the descriptions
  (`list_tokens`) before choosing; `add_token` and `update_token` take one and updates keep it.
- A token name is lower-case words joined by `-` after `--`; a value holds no `; { } < >`, backslash,
  line break, comment or unpaired quote. `save_tokens` cannot remove a token still in use.
- A project may have values of its own for tokens of the design system. Only those that differ are
  kept, in its `styles/project-tokens.yaml`, written by `set_project_tokens` (which names the project;
  the other token tools change the system); a sync keeps them. The project's `tokens.css`, in previews
  and downloads, holds the copy with these values, and its tokens sheet marks them "This project"
  (本專案), the system's value on hover. Writing that file any other way is refused. CSS of screens and of the project's own components may not give a token a new value in
  `:root` or `html`: a write that adds one is refused, and one from before is only warned of, also by
  `check_screens`.
- The tokens sheet shows only tokens: swatches, type specimens, spacing bars, radius boxes and
  shadows, each with its name, value and description.
- Fonts are uploaded by agents (`upload_asset`, with `family`; woff, woff2, ttf or otf). A font goes to
  the design system with a `--font-family-*` token, so a project has it after a sync.


### Marking components
"Mark components" (標示元件), at the top right of the preview of a screen and of the overview, frames
every copy of a component there in teal with its name, and the variant unless it is the default: the
same copies the design tab counts, nested ones included. Pointing at one says the name and whether it
is a project or a design system component. It is apart from "Mark interactions", and both may be on.

### Comments
Screens, the specification, a project's design tab and the design system (tokens and terminology too)
comment in the same way. The overview takes none.

- One comment box, in a small window that opens beside the picked element, or over the toolbar by its
  "page comment" (整頁註解) button. A comment is about one element or about the whole page. New screens
  and components are asked for there too. The window stays inside the browser window (beside the
  element, or where it was clicked when the element leaves no room), follows the element as the page
  scrolls. It is one box, with the ✕ in its corner, dragged where there is nothing to type in or press.
  Clicking elements does not move a window that has text. Escape, its ✕ or a click
  elsewhere closes it; the preview's toolbar does not. Clicking what it is about opens it again.
- A comment half written is kept when the window closes and while other pages are looked at. It is
  filed on the page it was begun on (screen, specification page, variant of a component): a chip in the
  window names it, and its ✕ moves the comment to the page shown.
- The numbers on the page can be clicked, annotating or not: the window then shows those comments,
  with the same status and actions as in the panel (that of a whole page or component is at its top left). A click on a number never reaches the page.
- The side panel starts closed, and the browser remembers whether it is open. Closed, its button
  shows how many comments are not implemented (amber when some have waited over a minute) and a dot
  for what an agent does: working, waiting, failed, done or anything new since the panel was last
  open. Open, it has the messages, the comments, the history and the buttons to copy comments. A new
  project opens it for the next steps until the person has chosen.
- An element made by JavaScript is found again by its static parent, `data-map-item` and
  `data-map-key`. Without a key it is found by position and text and marked "may be inaccurate"; one
  that is not on screen is flagged, never attached to another element.
- A comment on one element takes no other: with nothing typed, clicking another element moves it
  there; with something typed, clicking elsewhere in the page does nothing. A closed window with such
  a draft opens at the element clicked next, with the same text.
- The window for the whole page is closed by a click in the preview, annotating or not, with its text
  kept. That click does nothing else: it opens no other comment and the page does not get it. The
  "page comment" button leaves annotating as it was.
- Only a comment on the whole page points at places: typing @ (or ＠) shows "click what you mean" in
  the window, and the next element clicked, annotating or not, takes the place of the @ as
  a tag `1 <label>` (stored and sent as `[1 <label>]`), marked ① on screen. Typing on, or Escape (the
  window stays), leaves the @ as text. The window does not move. A draft that has places comes back
  as that window when an element is clicked while annotating. The comment stays about the whole page. The prompt says
  which element each one is. While the window is open each shows its number with a ✕ on the element, which takes it out, and
  so does the frame of the element a comment is about, whose ✕ lets go of it and closes the window: the
  text is kept, and opens on the next element clicked. The window's own ✕ only closes. Only those
  that are not in sight, as on another page, are listed under the box, each with its ✕.
- A place in a comment reads as a tag wherever the comment is shown: while typing, where the cursor
  steps over it and Backspace or Delete take it whole, in the window, the panel, the history and the
  messages. The stored text, what agents get and copied comments keep `[1 <label>]`.
- A comment opened in the window has no "show" button: its element is there. The panel keeps it.
- The window does not name what is framed beside it: it has no element name or location line, neither
  while writing nor when reading a comment (the panel has them, and so does the window when the element
  is not on screen).
- A comment is sent as it is added; there is no review step. It shows one of three states:
  **waiting** (等待抓取), **taken** (已抓取, as soon as an agent fetches it with `get_prompt` or its
  text is copied) and **implemented** (已實作: an element on its screen got the comment's
  `data-map-rev` and is not as it was when asked; for a component, the component has a newer version
  or a design token its style uses has another value). Waiting is amber, taken blue and implemented
  green, its card greyed. One that is
  not implemented stays in the panel. A taken one can be sent again (再送一次). A card has icons to show, send again and delete (after a
  confirmation); a comment is not edited, but deleted and written anew. Agents have no
  tool to set a state. A card also carries chips for the state held (hover, focus, pressed). "Show"
  brings back the preview width too and opens the comment at its element. Comments on one element share one numbered marker.
- "複製註解" copies the waiting comments as a prompt; where the clipboard cannot be used, the text is
  shown to copy by hand. `get_prompt` takes the waiting ones, or those of the `ids` given, and says so
  when none wait; `list_comments` returns only those already taken.
- A comment still waiting after a minute says so at the foot of the panel, asking the person to tell their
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
  picked in a column chart (Recharts) of tool calls; 全部 (all) is chosen to begin with. Everything
  below, and the listed messages, is about that time: the numbers of messages, tool calls
  and files changed, the rankings and the failures.
- Which tools were called how often, grouped by what they work on, and which files were changed
  most often (one for each call that changed it), under their folders. Both are trees with a bar on
  every row; a group or folder adds up what is under it and can be folded.
- Laid out as one board: the choice of time, the totals, then the two rankings side by side.
- Failed calls of agents, also those refused for their arguments: tool, target, how often, the
  error, the message and when it last happened; clicking one lists its message. They are not
  among the calls anything else counts. Only the tool, the target, the time, the error (300
  characters) and the message are kept (`.map/failures.json`, the latest 200). The same failure of one
  message is listed once with a count, the newest first; they are kept, with the project the
  call named, else the open one; one that names a project which is not there, or that was refused
  only for passing no message, is not kept. Without a failure the card is not shown.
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
- Agents read it through MCP, and prompts tell them to follow it. `get_terminology` and
  `save_terminology` read and write it: each term has a word per language, and may have `avoid` (a list)
  and `note`; other shapes are refused.

### Languages
- The app is available in English and Traditional Chinese.

### Components

- UI that two or more features use, or that one screen repeats (posts, cards, list rows), is a
  component. A write that adds a block written out three or more times beside itself, without the
  outermost class of a component, is refused; repetition that was there before is only warned of,
  by the write and by `check_screens`. Imported files and lists built by JavaScript are not refused.
  Blocks with a class are alike when tag and first class are the same and most of their parts
  (two thirds of the smaller one's direct children) match the fullest one, so some may be lacking;
  without a class their direct children have to match. The component holds all that belongs to one
  item: the fullest is its default, each one lacking parts a variant.
- A component is a folder, `components/<name>/` (of the design system, and a project's copy of it) or
  `project-components/<name>/` (made by the project): a demo page that opens on its own, CSS and JS. The
  demo page declares variants (`<section data-variant>`), when to use it and states of its own.
- Pages hold copies of the markup, marked with the name and `data-map-component-version`, and link
  the component's CSS and JS. `insert_component` gives each copy its own `id`, so copies do not act
  on each other. It goes at the end of `<main>`, or where `into` (a key, an ID or a CSS selector of
  one element) and `position` (start, end, before, after) say, with the `attributes` given. Built in: button, tab, field, card, table and modal; every modal
  uses the modal component.
- A demo page written as its `<section data-variant>` blocks alone is made a whole page, when it is
  written and at any later sync of its project (opening it, or any write; so also for earlier ones):
  tokens, base styles, its own CSS and JS, and those of the components it uses, told by their
  classes, `data-component`, or a `data-` attribute their code looks for (as icons drawn by
  script). One made from an element of a screen also gets the component files that screen links.
  Its version stays, so copies are not written again. Whole pages are left as they are.
- In the app a demo page is served as the screens show it: with the project's own component files
  that every screen loads (its colours, icons drawn by script), and a component of the project in
  the screens' content column, where a class most screens wrap their content in gives its width. The
  files stay as written. The count of copies is left out while there are none.
- Design system › Components, and a project's Design tab, show a tree of components and variants (in a project, what it made and what the
  design system gave it are two tabs), and one variant
  in its own frame, on a dotted background that tells the component from the page. One line above it
gives the name, when to use it and, in a project, how often it is used; its class names are the
name's tooltip. It is annotated exactly like a screen: the same floating toolbar (Annotate,
  Freeze, page comment, Reload), width buttons, shortcut keys and comment window, and the same side panel: what agents
  are doing, the history window, the comments still to do, and the `/loop` command. There are no state buttons: a state is
  reached by using the component and freezing it. Each variant has its own link.

### Agents (MCP)

Context (`get_context`), projects and files
(`list_projects`, `create_project`, `import_project`,
`list_files`, `read_file`, `update_file`, `edit_file`, `delete_file`, `upload_asset`), screens and the guide
(`create_screen`, `rename_screen`, `delete_screen`, `set_start`, `set_states`, `get_map`, `add_interaction`, `update_interaction`,
`delete_interaction`), the token, terminology and component operations, `check_screens`,
`sync_design_system`, `report_done`, and the review operations in the review spec. Deleting a project is not offered to
agents.

`import_project` uploads the split files and the map in one call. Problems with the map and with
keys are returned as warnings. The whole import is refused by a path outside the project, an existing
design system file, a file that is not text (images go with `upload_asset`), a screen with a `<style>`,
a style attribute, a word to avoid or a copy that differs from its component, and CSS that newly gives
tokens values in `:root`. Components it does not have yet, under `project-components/<name>/`, become
the project's own. Into a new project it removes the placeholder home screen and specification
index, unless the import brings its own.

### What the other tools refuse or report

- `read_file` takes `file`, or `files` to read several at once, each under a line `=== path ===`.
  `plain: true` leaves `data-map-id` and `data-map-rev` out of the elements of pages (about a
  quarter less to read). With `element` (keys, IDs or `key[item]`, one file) it returns only those
  elements, exactly as written or plain, so that they work as `old` in `edit_file`; that does not
  count as having read the file.
- In a page, `old` and `new` of `edit_file` may leave those two attributes out. An `old` without
  them must be there exactly once in the page as read without them, even where the IDs would tell
  two places apart; one that writes them out must match them. Elements that remain keep what they
  had, matched by ID, key, being the same, or else their place among those of the same tag. An element
  that is gone or became another tag loses its ID, and the result lists each as `removed`.
- An object or list sent as JSON text is taken as what it says. When a deploy changes the tools, a
  client that was connected is told (`notifications/tools/list_changed`) ahead of the answer to its
  next call; no stream is held open.
- `list_projects`, `list_files` and `read_file` only read. An agent that makes or names a project never
  changes which one the app shows, unless none is shown.
- `update_file` writes `html`, `css`, `js`, `json`, `md`, `svg` and `yaml` only. `edit_file` replaces
  parts, each found exactly once, or changes nothing. `delete_file` of a screen's page deletes the
  screen, and it answers with references now broken. `upload_asset` puts an image (png, jpg, gif,
  webp, svg, ico, avif) under the path given.
- `add_interaction` with several steps writes all or none.
- A component name is lower-case letters, digits and `-`, and unused. `insert_component` with `words`
  is refused if they would drop a button or other control of the copy.
- Each recorded call keeps how many characters it returned (all blocks of the answer, as the agent
  got it), how long it took and whether a read asked for a part only.
  Statistics shows the total with how many calls it covers, the tools by calls or by characters (with the average) and the ten
  largest results and the ten slowest calls; calls from before sizes were kept are left out of these.
- `report_done` takes a summary of at most 300 characters, and `more` when only a part is done.
- `check_screens` reports, for each screen: what a write would refuse, repeated blocks, broken keys,
  paths and references, things only a server can run, what lies outside the platform, steps that point
  at nothing and links or dialog openers without a step; for components their keys and paths; for the
  specification broken links, screens no page links to and words to avoid.
- `check_screens` with `layout: true` also renders each screen, as it starts and in each declared
  state, 390 px wide in a headless browser of the server, and tells in words and pixels of: a field
  narrower than a button in the same container, a gap or overlap between fixed bars and the nav,
  content a fixed bar hides even when scrolled to the end, and buttons with no space between them.
  Elements are named by key or ID. Each page is then tried with more in it: long words without a
  space typed into its fields, 30 entries sent with its forms, and 8 more rows of its lists with 40
  such characters; it tells of a page or panel that starts scrolling sideways (rows meant to be
  swiped are left out) and of a newest entry that is not in view. Over the whole project it also
  tells of the header component, the back button or the nav being elsewhere on some screens than on
  most. `screen` measures one screen, without that comparison; one call measures at most 100, up
  to 5 at a time (a cap over all calls, so that calls made together wait their turn). No
  screenshot is taken. While a page is tried with more in it, it is kept from leaving (as a form
  that publishes and opens another screen would). The run also lists what no declared state shows:
  elements of the page that start `hidden` (not those that only hold a component's words,
  `data-map-prop`), and texts the screen's own script assigns whole to `textContent` or
  `innerText`, one literal or one of two. Texts built from parts, set in other ways or by a
  component's script are not looked for. It is told only of screens of which every state was
  measured. The app shows the same, closed and grey above the preview, as 「未涵蓋 N」 with a name
  each, for as long as the screen is as measured. A run is
  kept with all its text and time, marked as one; a screen that could not be measured is listed with
  the failed calls. Fonts of the server
  differ a little from a person's, so widths of text may too.
- The app shows what was measured: a small ruler mark on a screen with problems in the list, and
  above its preview a closed line 「版面問題」 which opens to each problem in the app's language, the
  elements named by key or ID, with a button per state it shows in that brings the screen to it.
  Only the last measuring of each screen is kept (`.map/layout.json`, left out of downloads), with
  what the screen was made of then: its own files, the shared ones and its declared states. Once any
  of these differs, nothing is told of that screen until it is measured again. What comes of
  comparing screens goes once any screen differs. The app itself does not measure.

### Shared with Review
Element IDs, file storage, download and safety rules follow [review.md](review.md).
