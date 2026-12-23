import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import type { Problem, SystemVersion } from '../shared/types.ts'

// The configuration is read on import, so the data folder has to be set first.
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'map-data-'))
process.env.DATA_DIR = data
process.env.SEED_PROJECT = 'test'
const { runAction } = await import('../server/actions/index.ts')
const { checkScreen, systemRules } = await import('../server/services/compliance.ts')
const project = await import('../server/services/project.ts')
const { listVersions } = await import('../server/services/history.ts')
const { getState, openProject, prepareSystem } = await import('../server/services/workspace.ts')
const { componentsPage } = await import('../server/preview/sample.ts')

const at = (...parts: string[]) => path.join(data, ...parts)
const read = (...parts: string[]) => fs.readFileSync(at(...parts), 'utf8')
const write = (file: string, content: string) => fs.writeFileSync(at(file), content)
const agent = <T = unknown>(action: string, args: object = {}) => runAction(action, args, 'mcp') as T
const idOf = (file: string, tag: string) => new RegExp(`<${tag}\\b[^>]*data-map-id="([^"]+)"`).exec(read(file))![1]
const codes = () =>
  Object.values(agent<Record<string, Problem[]>>('check_screens')).flatMap((p) => p.map((x) => x.code))

// Two older projects, each with something of its own.
for (const name of ['test', 'other']) project.createProject(at(name))
write('test/styles/tokens.css', ':root {\n  --color-primary: #111111;\n  --radius-small: 4px;\n}\n')
write(
  'other/styles/tokens.css',
  ':root {\n  --color-primary: #222222;\n  --color-extra: #333333;\n  --radius: 8px;\n}\n',
)
fs.appendFileSync(at('other/styles/components.css'), '.ribbon { color: var(--color-extra); }\n')
fs.appendFileSync(at('other/terminology.yaml'), 'order:\n  en: Order\n  avoid: [Purchase]\n')
prepareSystem()

// Runs before any project is open.
const early = '<button class="button" type="button">Go</button>\n'
fs.mkdirSync(at('.system/components'), { recursive: true })
write('.system/components/early.html', early)
const closed = { state: getState(), source: agent<string>('get_component', { name: 'early' }) }
agent('update_component', { name: 'early', html: early.replace('Go', 'Start') })
openProject(at('other'))

test('serves and changes the design system with no project open', () => {
  assert.equal(closed.state.path, null)
  assert.ok(closed.state.tokens.length > 0 && closed.state.tokensYaml.includes('primary'))
  assert.deepEqual(closed.state.systemComponents, ['early'])
  assert.equal(closed.source, early)
  assert.match(read('test/components/early.html'), /Start/)
  const sample = componentsPage([['early', early]], 'zh-Hant')
  assert.match(sample, /共用元件/)
  assert.ok(sample.includes(early.trim()))
})
after(() => fs.rmSync(data, { recursive: true, force: true }))

test('puts the system together from the projects, the named one winning', () => {
  const css = read('.system/styles/tokens.css')
  for (const line of ['primary: #111111', 'extra: #333333', 'radius: 8px', 'radius-small: 4px']) {
    assert.ok(css.includes(line), line)
  }
  assert.match(read('.system/styles/components.css'), /\.ribbon/)
  assert.match(read('.system/terminology.yaml'), /Purchase/)
  for (const name of ['test', 'other']) assert.equal(read(`${name}/styles/tokens.css`), css)
  // What "other" had before is still in its history.
  assert.match(read('other/.map/versions/1/files/styles/tokens.css'), /#222222/)
  assert.equal(listVersions(at('other'))[1].source, 'system')
})

test('versions every change of the system, updates all projects and restores', () => {
  agent('update_token', { name: '--color-primary', value: '#abcdef' })
  for (const name of ['test', 'other']) assert.match(read(`${name}/styles/tokens.css`), /#abcdef/)
  const last = agent<SystemVersion[]>('list_system_versions').at(-1)!
  assert.equal(last.source, 'mcp')
  assert.deepEqual(last.items, [{ kind: 'token', name: 'color-primary', change: 'changed' }])
  agent('restore_system_version', { number: 1 })
  assert.match(read('test/styles/tokens.css'), /#111111/)
  assert.equal(agent<SystemVersion[]>('list_system_versions').at(-1)!.source, 'restore')
  assert.throws(() => agent('save_tokens', { yaml: 'color:\n  primary: "#000000"\n' }), { code: 'tokenInUse' })
})

test('lets agents change the system only through its own operations', () => {
  const spellings = ['styles/tokens.yaml', './styles/tokens.css', 'styles\\components.css', 'Terminology.yaml']
  for (const file of [...spellings, 'components/x.html', 'screens/../styles/tokens.css']) {
    assert.throws(() => agent('update_file', { file, content: '' }), { code: 'systemFile' }, file)
  }
  agent('save_styles', { css: `${agent<string>('get_styles')}.new { margin: 0; }\n` })
  assert.match(read('test/styles/components.css'), /\.new/)
})

test('refuses and reports screens that do not follow the system', () => {
  const good = read('other/screens/home.html')
  const broken: [string, string][] = [
    ['screenStylesheets', good.replace('</head>', '<link rel="stylesheet" href="mine.css"></head>')],
    ['screenStyleTag', good.replace('</head>', '<style>p{}</style></head>')],
    ['screenStyleAttribute', good.replace('<p ', '<p style="color:red" ')],
    ['screenAvoidedWord', good.replace('</p>', ' Submit</p>')],
    ['screenComponent', good.replace('<p ', '<p data-map-component="gone" ')],
  ]
  for (const [code, content] of broken) {
    assert.throws(() => agent('update_file', { file: 'screens/home.html', content }), { code }, code)
  }
  assert.deepEqual(codes(), [])
  assert.deepEqual(checkScreen(good, systemRules(at('.system'))), [])
  // Edited outside the app: it cannot be refused, so it is reported.
  write('other/screens/home.html', broken[2][1])
  assert.deepEqual(codes(), ['screenStyleAttribute'])
  write('other/screens/home.html', good)
})

test('keeps hidden blocks hidden once a project needs it', () => {
  write('.system/styles/components.css', '.field { display: block; }\n')
  const elementId = idOf('other/screens/home.html', 'p')
  agent('set_hidden', { screen: 'home', elementId, hidden: true })
  assert.match(read('test/styles/components.css'), /\[hidden\] \{ display: none !important; \}/)
  agent('set_hidden', { screen: 'home', elementId, hidden: false })
})

test('keeps when to use a token', () => {
  write(
    '.system/styles/tokens.yaml',
    'color:\n  primary:\n    value: "#2563eb"\n    description: Main actions\n  text: "#111111"\n',
  )
  const listed = () => agent('list_tokens', {}) as { name: string; value: string; description?: string }[]
  assert.deepEqual(listed()[0], { name: '--color-primary', value: '#2563eb', description: 'Main actions' })
  assert.equal(listed()[1].description, undefined)
  agent('update_token', { name: '--color-primary', value: '#1d4ed8' })
  assert.equal(listed()[0].description, 'Main actions')
  agent('update_token', { name: '--color-text', value: '#111111', description: 'Body text' })
  assert.equal(listed()[1].description, 'Body text')
  agent('add_token', { name: '--radius', value: '6px', description: 'Corners' })
  assert.equal(listed()[2].description, 'Corners')
  agent('add_token', { name: '--radius-lg', value: '8px' })
  assert.equal(listed().length, 4)
  assert.match(read('test/styles/tokens.css'), /--color-primary: #1d4ed8;/)
})

test('shares components and brings project copies back in step', () => {
  agent('create_component', {
    screen: 'home',
    elementId: idOf('other/screens/home.html', 'button'),
    name: 'main-button',
  })
  assert.equal(read('test/components/main-button.html'), read('.system/components/main-button.html'))
  const html = '<button class="button big" type="button">Primary button</button>\n'
  agent('update_component', { name: 'main-button', html })
  assert.equal(read('test/components/main-button.html'), html)
  assert.match(read('other/screens/home.html'), /class="button big"/)

  write('other/components/main-button.html', '<b>mine</b>\n')
  write('other/components/stray.html', '<b>stray</b>\n')
  openProject(at('other'))
  assert.equal(read('other/components/main-button.html'), html)
  assert.ok(!fs.existsSync(at('other/components/stray.html')))
})
