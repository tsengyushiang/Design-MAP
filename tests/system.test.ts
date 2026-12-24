import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import type { SystemVersion } from '../shared/types.ts'

// The configuration is read on import, so the data folder has to be set first.
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'map-data-'))
process.env.DATA_DIR = data
process.env.SEED_PROJECT = 'test'
const { runAction } = await import('../server/actions/index.ts')
const { listVersions } = await import('../server/services/history.ts')
const { getState, openProject, prepareSystem } = await import('../server/services/workspace.ts')

const at = (...parts: string[]) => path.join(data, ...parts)
const read = (...parts: string[]) => fs.readFileSync(at(...parts), 'utf8')
const write = (file: string, content: string) => {
  fs.mkdirSync(path.dirname(at(file)), { recursive: true })
  fs.writeFileSync(at(file), content)
}
const agent = <T = unknown>(action: string, args: object = {}) =>
  runAction(action, { prompt: 'test', replyingTo: '', project: 'test', ...args }, 'mcp') as T

const screen = (body: string) =>
  `<!doctype html><html><head><link rel="stylesheet" href="../styles/tokens.css"><link rel="stylesheet" href="../styles/components.css"></head><body>${body}</body></html>\n`

// Two projects of an earlier release: one style sheet, screens/, and clicks only the preview knew.
write('test/styles/tokens.css', ':root {\n  --color-primary: #111111;\n  --radius-small: 4px;\n}\n')
write(
  'test/styles/components.css',
  '[hidden] { display: none !important; }\nbody { margin: 0; }\n.button { color: var(--color-primary); }\n.button-danger { color: red; }\n.input { width: 1px; }\n',
)
write(
  'test/screens/home.html',
  screen(
    '<main><button class="button tab" data-map-id="el-tab" data-map-rev="r1">Tab</button><p data-map-id="el-panel" hidden>Panel</p><button class="button" data-map-id="el-add">Add</button></main>',
  ),
)
write(
  'test/screens/add.html',
  screen('<main data-map-id="el-main"><h1>Add user</h1><input data-map-id="el-name"></main>'),
)
write(
  'test/map.json',
  JSON.stringify({
    start: 'home',
    screens: [{ id: 'add', kind: 'modal' }],
    interactions: [
      { id: 'i1', from: 'home', element: 'el-tab', type: 'show', to: 'home', targets: ['el-panel'] },
      { id: 'i2', from: 'home', element: 'el-add', type: 'open-modal', to: 'add' },
    ],
  }),
)
write(
  'test/.map/comments.json',
  JSON.stringify([
    {
      id: 'r1',
      screen: 'add',
      elementId: 'el-name',
      elementText: '',
      state: 'default',
      version: 1,
      viewport: '1x1',
      comment: 'Wider',
      status: 'open',
    },
  ]),
)
write('other/styles/tokens.css', ':root {\n  --color-extra: #333333;\n}\n')
write('other/styles/components.css', '.ribbon { color: var(--color-extra); }\n')
write('other/screens/home.html', screen('<main><div class="ribbon">New</div></main>'))
prepareSystem()
openProject(at('test'))

after(() => fs.rmSync(data, { recursive: true, force: true }))

test('splits the style sheet of earlier releases into base styles and components', () => {
  assert.match(read('.system/styles/base.css'), /body \{ margin: 0; \}/)
  assert.match(read('.system/components/button/button.css'), /button-danger/)
  assert.match(read('.system/components/field/field.css'), /\.input/)
  assert.match(read('.system/components/ribbon/ribbon.css'), /ribbon/)
  assert.match(read('.system/components/modal/modal.js'), /data-open/)
  assert.ok(!fs.existsSync(at('.system/styles/components.css')))
  const demo = read('.system/components/button/button.html')
  assert.match(demo, /data-variant="danger"/)
  assert.match(demo, /href="button\.css"/)
  assert.match(read('.system/styles/tokens.css'), /#111111/)
})

test('moves older projects to feature folders and keeps what clicks did', () => {
  assert.ok(!fs.existsSync(at('test/screens')))
  const home = read('test/features/home/home.html')
  assert.match(home, /href="\.\.\/\.\.\/styles\/tokens\.css"/)
  assert.match(home, /href="\.\.\/\.\.\/components\/button\/button\.css"/)
  assert.match(home, /src="\.\.\/\.\.\/components\/modal\/modal\.js"/)
  assert.match(home, /src="home\.js"/)
  assert.match(home, /data-action="i1"/)
  assert.match(home, /data-open="modal-add"/)
  assert.match(home, /data-map-component="modal"/)
  assert.match(home, /data-map-id="el-name"/)
  assert.match(read('test/features/home/home.js'), /data-block/)
  // The modal screen became part of the screen that opens it, comment and all.
  assert.ok(!fs.existsSync(at('test/features/add')))
  assert.equal(getState().comments[0].screen, 'home')
  const steps = getState().map.interactions
  assert.deepEqual(
    steps.map((s) => [s.type, s.broken]),
    [
      ['update', false],
      ['open-modal', false],
    ],
  )
  assert.equal(listVersions(at('test'))[1].source, 'migrate')
  assert.match(read('test/index.html'), /features\/home\/home\.html/)
})

test('versions every change of the system, updates all projects and restores', () => {
  const first = agent<SystemVersion[]>('list_system_versions').length
  assert.throws(() => agent('update_token', { name: '--color-primary', value: '#abcdef' }), { code: 'summaryNeeded' })
  agent('update_token', { name: '--color-primary', value: '#abcdef', summary: 'Softer primary' })
  for (const name of ['test', 'other']) assert.match(read(`${name}/styles/tokens.css`), /#abcdef/)
  // It applies at once, and is a version only once a person saves it.
  assert.equal(agent<SystemVersion[]>('list_system_versions').length, first)
  assert.deepEqual(getState().systemPending!.summaries, ['Softer primary'])
  assert.throws(() => agent('restore_system_version', { number: first, summary: 'back' }), { code: 'saveFirst' })
  assert.throws(() => agent('save_system_version', { message: 'x' }), { code: 'unknownAction' })
  runAction('save_system_version', { message: 'My words' }, 'app')
  assert.equal(getState().systemPending, null)
  const last = agent<SystemVersion[]>('list_system_versions').at(-1)!
  assert.equal(last.message, 'My words')
  assert.equal(last.source, 'mcp')
  assert.deepEqual(last.items, [{ kind: 'token', name: 'color-primary', change: 'changed' }])
  agent('restore_system_version', { number: first, summary: 'Back to the first' })
  assert.match(read('test/styles/tokens.css'), /#111111/)
  runAction('discard_system_changes', {}, 'app')
  assert.match(read('test/styles/tokens.css'), /#abcdef/)
  agent('restore_system_version', { number: first, summary: 'Back to the first' })
  assert.throws(() => agent('save_tokens', { yaml: 'color:\n  primary: "#000000"\n', summary: 'Less' }), {
    code: 'tokenInUse',
  })
})

test('lets agents change the system only through its own operations', () => {
  const spellings = ['styles/tokens.yaml', './styles/tokens.css', 'styles\\components.css', 'Terminology.yaml']
  for (const file of [...spellings, 'components/x/x.html', 'features/../styles/tokens.css']) {
    assert.throws(() => agent('update_file', { file, content: '' }), { code: 'systemFile' }, file)
  }
  // Base styles have no tool of their own: update_file writes them for every project.
  agent('update_file', {
    file: 'styles/base.css',
    content: `${read('.system/styles/base.css')}.new { margin: 0; }\n`,
    summary: 'A new class',
  })
  assert.match(read('other/styles/base.css'), /\.new/)
})

test('keeps when to use a token', () => {
  write(
    '.system/styles/tokens.yaml',
    'color:\n  primary:\n    value: "#2563eb"\n    description: Main actions\n  text: "#111111"\n',
  )
  const listed = () => agent('list_tokens', {}) as { name: string; value: string; description?: string }[]
  assert.deepEqual(listed()[0], { name: '--color-primary', value: '#2563eb', description: 'Main actions' })
  agent('update_token', { name: '--color-primary', value: '#1d4ed8', summary: 'Darker' })
  assert.equal(listed()[0].description, 'Main actions')
  agent('add_token', { name: '--radius', value: '6px', description: 'Corners', summary: 'Corners' })
  assert.equal(listed()[2].description, 'Corners')
  assert.match(read('test/styles/tokens.css'), /--color-primary: #1d4ed8;/)
})
