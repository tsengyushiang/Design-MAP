/** A full screen around some body content. */
export const page = (title: string, body: string) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <link rel="stylesheet" href="../styles/tokens.css">
  <link rel="stylesheet" href="../styles/components.css">
</head>
<body>
${body}
</body>
</html>
`

/** Screen templates that every project can use. */
export const builtInTemplates: Record<string, string> = {
  blank: `  <main class="card">
    <h1>Untitled</h1>
  </main>`,
  list: `  <main class="card">
    <h1>Users</h1>
    <button class="button" type="button">Add user</button>
    <table class="table">
      <tr><th>Name</th><th>Email</th></tr>
      <tr><td>Alex</td><td>alex@example.com</td></tr>
    </table>
  </main>`,
  form: `  <main class="card">
    <h1>Add user</h1>
    <label class="field">Name <input class="input" type="text"></label>
    <label class="field">Email <input class="input" type="email"></label>
    <button class="button" type="button">Save</button>
    <button class="button button-secondary" type="button">Cancel</button>
  </main>`,
}

/** Files of a new project. */
export const projectFiles: Record<string, string> = {
  'styles/tokens.css': `:root {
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
`,
  'styles/components.css': `/* A hidden block stays hidden whatever class it has. Interactions show it. */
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

.card {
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
.tab { background: transparent; color: var(--color-muted); }
.tab[aria-selected="true"] { background: var(--color-primary); color: var(--color-on-primary); }
.button:hover { filter: brightness(1.1); }
.button:focus-visible { outline: 2px solid var(--color-text); outline-offset: 2px; }
.button:active { filter: brightness(0.9); }
.button:disabled { opacity: 0.5; cursor: default; }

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
`,
  'screens/home.html': page(
    'Home',
    `  <main class="card">
    <h1>New project</h1>
    <p>This is the first screen.</p>
    <button class="button" type="button">Primary button</button>
  </main>`,
  ),
  'README.md': `# Rules for agents

- One HTML file per page or modal, in screens/.
- Tokens, terminology, component styles and shared components are the design system. All
  projects share it, and this folder only holds a copy that cannot be edited.
- Screens link ../styles/tokens.css and ../styles/components.css only. No <style>, no style attributes.
- Take the wording of buttons, labels and titles from terminology.yaml. Never use a word under "avoid".
- To change the design system use add_token, update_token, save_tokens, save_terminology,
  save_styles, create_component or update_component. Every project follows, so ask first.
  check_screens lists the screens that do not follow it.
- A tab is <button class="button tab">, with aria-selected="true" on the one shown first.
- Call list_tokens and read each description before choosing a token: it says when to use it.
  Give add_token a description, too.
- Use existing tokens and components. Ask before creating new ones.
- Plain HTML and CSS only. Do not add JavaScript.
- A block that only appears after a click (tab panel, accordion, filter panel, message) gets the
  plain HTML attribute hidden. Connect it with add_interaction, type show, hide or toggle, and the
  data-map-ids of the blocks in targets. A tab is one show plus one hide on the same element.
  Do not write JavaScript for it.
- Keep data-map-id. Set data-map-rev="<request id>" on elements you change or add.
- Copies of a shared component stay as the component is. Use update_component, not hand edits.
- In a component, mark content that differs per copy with data-map-prop="<name>".
`,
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
