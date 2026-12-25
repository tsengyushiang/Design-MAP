const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')

const document = (title: string, head: string, body: string) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
${head}  <title>${escape(title)}</title>
</head>
<body>
${body}
</body>
</html>
`

/** A feature page around some body content. The links to styles and scripts are added for it. */
export const page = (title: string, body: string) => document(title, '', body)

export interface DemoVariant {
  id: string
  title: string
  template: string
  /** What the demo needs next to it, such as the button that opens it. */
  extra: string[]
}

/** The page that shows a component on its own. */
export function demoPage(
  name: string,
  {
    description,
    stateKeys,
    variants,
  }: { description: string; stateKeys: Record<string, string>; variants: DemoVariant[] },
) {
  const meta = [
    ...(description ? [`  <meta name="description" content="${escape(description)}">\n`] : []),
    ...Object.entries(stateKeys).map(([state, key]) => `  <meta name="state:${state}" content="${escape(key)}">\n`),
  ].join('')
  const sections = variants
    .map(
      (v) =>
        `  <section data-variant="${escape(v.id)}" data-title="${escape(v.title)}">\n    ${[...v.extra, v.template].join('\n    ')}\n  </section>`,
    )
    .join('\n')
  return document(name, meta, sections)
}

/** Screen templates of create_screen. */
export const builtInTemplates: Record<string, string> = {
  blank: `  <main class="card">
    <h1>Untitled</h1>
  </main>`,
  list: `  <main class="card">
    <h1>Users</h1>
    <button class="button" type="button" data-map-key="add">Add user</button>
    <table class="table">
      <tr><th>Name</th><th>Email</th></tr>
      <tr data-map-item="alex"><td>Alex</td><td>alex@example.com</td></tr>
    </table>
  </main>`,
  form: `  <main class="card">
    <h1>Add user</h1>
    <label class="field">Name <input class="input" type="text" data-map-key="name"></label>
    <label class="field">Email <input class="input" type="email" data-map-key="email"></label>
    <button class="button" type="button" data-map-key="save">Save</button>
    <button class="button button-secondary" type="button" data-map-key="cancel">Cancel</button>
  </main>`,
}

export const defaultTokens = `:root {
  --color-primary: #2563eb;
  --color-on-primary: #ffffff;
  --color-secondary: #e2e8f0;
  --color-background: #f8fafc;
  --color-surface: #ffffff;
  --color-text: #0f172a;
  --color-muted: #64748b;
  --color-border: #cbd5e1;
  --color-success: #16a34a;
  --color-warning: #d97706;
  --color-danger: #dc2626;
  --font-family-body: system-ui, sans-serif;
  --font-family-heading: system-ui, sans-serif;
  --font-family-code: ui-monospace, monospace;
  --font-size-small: 14px;
  --font-size-body: 16px;
  --font-size-title: 28px;
  --font-weight-regular: 400;
  --font-weight-bold: 700;
  --line-height-body: 1.5;
  --space-small: 8px;
  --space-medium: 16px;
  --space-large: 32px;
  --radius-small: 4px;
  --radius-medium: 8px;
  --shadow-card: 0 1px 3px rgba(15, 23, 42, 0.12);
}
`

/** Links follow the token too, instead of the browser's blue. A class on a link still wins. */
export const linkStyles = `a {
  color: var(--color-primary);
}

a:hover {
  text-decoration-thickness: 2px;
}
`

export const defaultBase = `/* A hidden element stays hidden whatever class it has. Scripts show it. */
[hidden] { display: none !important; }

body {
  margin: 0;
  padding: var(--space-large);
  background: var(--color-background);
  color: var(--color-text);
  font-family: var(--font-family-body);
  font-size: var(--font-size-body);
  line-height: var(--line-height-body);
}

h1 {
  margin: 0 0 var(--space-medium);
  font-family: var(--font-family-heading);
  font-size: var(--font-size-title);
  font-weight: var(--font-weight-bold);
}

${linkStyles}`

/** The rules of built-in components, written like a single style sheet and then split. */
export const defaultStyles = `.card {
  padding: var(--space-large);
  border-radius: var(--radius-medium);
  background: var(--color-surface);
  box-shadow: var(--shadow-card);
}

.button {
  padding: var(--space-small) var(--space-medium);
  border: 0;
  border-radius: var(--radius-medium);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font: inherit;
  cursor: pointer;
}

.button-secondary { background: var(--color-secondary); color: var(--color-text); }
.button-danger { background: var(--color-danger); color: var(--color-on-primary); }
.button:hover { filter: brightness(1.1); }
.button:focus-visible { outline: 2px solid var(--color-text); outline-offset: 2px; }
.button:active { filter: brightness(0.9); }
.button:disabled { opacity: 0.5; cursor: default; }
.tab { background: transparent; color: var(--color-muted); }
.tab[aria-selected="true"] { background: var(--color-primary); color: var(--color-on-primary); }

.field { display: block; margin-bottom: var(--space-medium); }
.input {
  display: block;
  box-sizing: border-box;
  width: 100%;
  max-width: 320px;
  padding: var(--space-small);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-small);
  font: inherit;
}

.table { width: 100%; margin-top: var(--space-medium); border-collapse: collapse; }
.table th, .table td { padding: var(--space-small); border-bottom: 1px solid var(--color-border); text-align: left; }
`

export const modalStyles = `.modal {
  position: fixed;
  inset: 0;
  z-index: 10;
  display: grid;
  place-items: center;
  padding: var(--space-medium);
  overflow: auto;
  background: rgba(15, 23, 42, 0.5);
}

.modal-box {
  box-sizing: border-box;
  width: 100%;
  max-width: 480px;
  padding: var(--space-large);
  border-radius: var(--radius-medium);
  background: var(--color-surface);
  box-shadow: var(--shadow-card);
}

.modal-actions { display: flex; justify-content: flex-end; gap: var(--space-small); margin-top: var(--space-medium); }
`

/** Opens with data-open="<id of the modal>", closes with data-close, the backdrop or Escape. */
export const modalScript = `(function () {
  var SELECTOR = '[data-component="modal"]'

  document.addEventListener('click', function (event) {
    var opener = event.target.closest('[data-open]')
    if (opener) {
      var modal = document.getElementById(opener.getAttribute('data-open'))
      if (modal) modal.hidden = false
      return
    }
    var box = event.target.closest(SELECTOR)
    if (box && (event.target === box || event.target.closest('[data-close]'))) box.hidden = true
  })

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return
    var open = document.querySelectorAll(SELECTOR + ':not([hidden])')
    if (open.length) open[open.length - 1].hidden = true
  })
})()
`

export const modalVariants: DemoVariant[] = [
  {
    id: 'default',
    title: 'Default',
    extra: ['<button class="button" type="button" data-open="example-modal" data-map-key="open">Open</button>'],
    template: `<div class="modal" data-component="modal" id="example-modal" role="dialog" aria-modal="true" hidden>
      <div class="modal-box">
        <h2 data-map-prop="title">Title</h2>
        <div data-map-prop="body"><p>Content</p></div>
        <div class="modal-actions" data-map-prop="actions"><button class="button button-secondary" type="button" data-close data-map-key="close">Cancel</button></div>
      </div>
    </div>`,
  },
]

/** How pages and components are written. Given to agents, and kept in each project's README. */
export const RULES = `Structure
- index.html is the entry point. Each feature is a folder, features/<name>/, with <name>.html, and
  <name>.css and <name>.js when it needs them. Every page must work when double-clicked (file://):
  relative paths only, plain <script> (no type="module"), no fetch().
- UI used by two or more features, or repeated on one screen (posts, cards, list rows), is a component,
  project-components/<name>/ with <name>.html (a demo page that opens on its own), <name>.css and
  <name>.js. Put each copy on the page with insert_component; a list built by JavaScript clones it.
- A repeated block is one component holding all that belongs to each item (a post: header, picture,
  actions, comments). The fullest item is the default; each one lacking parts is a variant of the
  same component (<section data-variant>), placed with data-map-variant.
- Every modal uses the modal component: content
  for one feature goes inside the copy, its code in the feature folder.
- styles/ holds the design tokens and base.css only. Tokens, base.css, terminology and the
  components the project was given are its copy of the design system: do not edit them here.
  The design system changes with its own tools, only when the user asks, and reaches this project
  with sync_design_system. New components are the project's own.
- Pages load nothing from outside the platform (no CDN scripts, web fonts or remote images): put
  files under assets/ and use relative paths.
- A project can have its own token values (colours, fonts, sizes): set them with
  set_project_tokens, never by giving the variables new values in CSS. A sync keeps them.
- A demo page declares variants with <section data-variant="name" data-title="Title">. The element
  with data-component="<name>", or else the first one, is what pages copy. <meta name="description">
  says when to use it; <meta name="state:open" content="<data-map-key>"> names a state of its own and
  the element clicked to reach it.
- Component JavaScript finds its elements by classes and data-component, never by data-map-*
  attributes, and works for several copies on one page (use event delegation).
- Put copies on a page with insert_component. Do not restyle or restructure a copy; fill the parts
  marked data-map-prop.
- Interactions are real JavaScript in the project files. No <style> and no style attributes; take
  values from the tokens, and words from terminology.yaml.

IDs
- data-map-id is assigned by the server. Never invent one, and keep the ones you find.
- Give every interactive element (button, link, field, anything with a click handler), and every
  element a step or comment points at, a data-map-key, unique within its component or feature
  (e.g. save, cancel). Keep the key when you move or restyle the element. Do not reuse a removed key.
- HTML built in JavaScript includes data-map-key too. Repeated items (rows, cards) also set
  data-map-item to a stable value of the data, such as a record ID, never the index. Sample data is
  the same on every load.

Usage guide (the map)
- Every interaction has a step: the element (its data-map-key), the trigger, what comes of it, and
  notes. Update the map whenever interactions are added, changed or removed.
- After writing, fix the warnings that come back before saying that a comment is done.

Specification
- spec/ holds the project specification as HTML pages, read by people in the app and delivered with
  the project. Keep it finely divided: spec/index.html links to everything, then one page for each
  screen and one for each topic (data, rules, decisions, what is left). Give each a <title>.
- Put the pages in folders by subject (spec/<subject>/<page>.html, deeper when it helps): the app
  shows the folders as a tree.
- Each page links styles/tokens.css and styles/base.css, and links the other pages and the screens
  it describes, all with addresses relative to its own folder. A link to a screen that is not made
  yet is fine: the app marks the page until the screen exists.
- A screen says where the list of screens puts it with <meta name="map:group" content="Subject">
  in its head, levels separated by "/". Group screens as soon as there are more than a few.
- A change to a screen is not finished until the pages that describe it say the same: do both in
  one go, without being asked. Write them in the language of the user.`

/** Around the rules in a project's README: between them the platform keeps the rules current. */
export const RULES_MARK = {
  begin: '<!-- design-map: rules, kept current by the platform; what the project adds goes after the end mark -->',
  end: '<!-- design-map: end of rules -->',
}
export const agentReadme = `# Rules for agents\n\n${RULES_MARK.begin}\n${RULES}\n${RULES_MARK.end}\n`

/** Files of a new project. The design system is copied in next to them. */
export const projectFiles: Record<string, string> = {
  'features/home/home.html': page(
    'Home',
    `  <main class="card">
    <h1>New project</h1>
    <p>This is the first screen.</p>
    <button class="button" type="button" data-map-key="primary">Primary button</button>
  </main>`,
  ),
  'spec/index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Overview</title>
  <link rel="stylesheet" href="../styles/tokens.css">
  <link rel="stylesheet" href="../styles/base.css">
</head>
<body>
  <main class="card">
    <h1>Overview</h1>
    <ul>
      <li><a href="../features/home/home.html">Home</a>: the first screen.</li>
    </ul>
  </main>
</body>
</html>
`,
  'README.md': agentReadme,
}

export const defaultTerminology = `# The words screens use. One entry per idea.
# Add a line per language. "avoid" lists words not to use instead.
save:
  en: Save
  zh-Hant: 儲存
  avoid: [Submit, OK]
  note: Button that keeps changes
cancel:
  en: Cancel
  zh-Hant: 取消
  avoid: [Abort]
delete:
  en: Delete
  zh-Hant: 刪除
  avoid: [Remove, Erase]
  note: For actions that cannot be undone
`
