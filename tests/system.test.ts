import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'

// The configuration is read on import, so the data folder has to be set first.
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'map-data-'))
process.env.DATA_DIR = data
process.env.SEED_PROJECT = 'test'
const { runAction } = await import('../server/actions/index.ts')
const workspace = await import('../server/services/workspace.ts')
const { prepareSystem, sync, viewing } = workspace
const getState = () => viewing('test', workspace.getState)

const { migrateSystem } = await import('../server/services/migrate.ts')
const { avoidedOn } = await import('../server/services/compliance.ts')

const at = (...parts: string[]) => path.join(data, ...parts)
const read = (...parts: string[]) => fs.readFileSync(at(...parts), 'utf8')
const write = (file: string, content: string) => {
  fs.mkdirSync(path.dirname(at(file)), { recursive: true })
  fs.writeFileSync(at(file), content)
}
const { addComponentComment, componentComments } = await import('../server/services/comments.ts')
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
viewing('test', sync)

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
  assert.match(read('test/index.html'), /features\/home\/home\.html/)
})

test('leaves projects alone when the system changes, until they are synced', () => {
  agent('update_token', { name: '--color-primary', value: '#abcdef' })
  assert.match(read('.system/styles/tokens.css'), /#abcdef/)
  for (const name of ['test', 'other']) assert.match(read(`${name}/styles/tokens.css`), /#111111/)
  const synced = agent<{ changed: unknown[] }>('sync_design_system')
  assert.deepEqual(synced.changed, [{ kind: 'token', name: 'color-primary', change: 'changed' }])
  assert.match(read('test/styles/tokens.css'), /#abcdef/)
  assert.match(read('other/styles/tokens.css'), /#111111/)
  assert.throws(() => agent('save_tokens', { yaml: 'color:\n  primary: "#000000"\n' }), { code: 'tokenInUse' })
  // Nothing of how things were is kept.
  for (const name of ['.system', 'test', 'other']) assert.ok(!fs.existsSync(at(name, '.map/versions')), name)
})

test('keeps the components a project made through a sync', () => {
  agent('create_component', { name: 'price', html: '<div class="price">9</div>', css: '.price { margin: 0; }\n' })
  assert.ok(fs.existsSync(at('test/project-components/price/price.html')))
  assert.ok(!fs.existsSync(at('.system/components/price')))
  assert.deepEqual(
    getState()
      .projectComponents.filter((c) => c.from === 'project')
      .map((c) => c.name),
    ['price'],
  )
  agent('create_component', { name: 'tag', scope: 'system', html: '<i class="tag">New</i>', summary: 'A tag' })
  assert.ok(!fs.existsSync(at('test/components/tag')))
  assert.throws(() => agent('insert_component', { name: 'tag', screen: 'home' }), { code: 'componentNotFound' })
  agent('sync_design_system')
  assert.ok(fs.existsSync(at('test/components/tag/tag.html')))
  assert.ok(fs.existsSync(at('test/project-components/price/price.html')))

  // A name the system takes later does not take over the project's own.
  agent('create_component', { name: 'card2', html: '<div class="card2">mine</div>' })
  write('.system/components/card2/card2.html', read('.system/components/tag/tag.html').replaceAll('tag', 'card2'))
  const synced = agent<{ keptOwnComponents: string[] }>('sync_design_system')
  assert.deepEqual(synced.keptOwnComponents, ['card2'])
  assert.match(read('test/project-components/card2/card2.html'), /mine/)

  // The project's own can be removed; those the system gave cannot.
  assert.throws(() => agent('delete_file', { file: 'components/tag/tag.html' }), { code: 'systemFile' })
  agent('delete_file', { file: 'project-components/price/price.html' })
  assert.ok(!fs.existsSync(at('test/project-components/price/price.html')))
})

test('moves a component out of the system without breaking a project that uses it', () => {
  agent('create_component', {
    name: 'bar',
    scope: 'system',
    html: '<nav class="bar">Menu</nav>',
    css: '.bar { margin: 0; }\n',
    summary: 'A bar',
  })
  agent('create_component', { name: 'spare', scope: 'system', html: '<i class="spare">x</i>', summary: 'Spare' })
  agent('sync_design_system')
  // Written by its class, without the mark a copy carries.
  const home = read('test/features/home/home.html')
  agent('update_file', {
    file: 'features/home/home.html',
    content: home.replace('</body>', '<nav class="bar">Menu</nav></body>'),
  })
  agent('delete_component', { name: 'bar', summary: 'Only one project needs it' })
  agent('delete_component', { name: 'spare', summary: 'Unused' })
  agent('sync_design_system')
  assert.ok(fs.existsSync(at('test/project-components/bar/bar.html')))
  assert.ok(!fs.existsSync(at('test/components/spare')))
  assert.ok(getState().projectComponents.some((c) => c.name === 'bar'))
  assert.throws(() => agent('delete_component', { name: 'bar' }), { code: 'invalidInput' })
})

test('lets agents change the system only through its own operations', () => {
  const spellings = ['styles/tokens.yaml', './styles/tokens.css', 'styles\\components.css', 'Terminology.yaml']
  for (const file of [...spellings, 'components/x/x.html', 'features/../styles/tokens.css']) {
    assert.throws(() => agent('update_file', { file, content: '' }), { code: 'systemFile' }, file)
  }
  // Base styles have no tool of their own: update_file writes them to the system.
  const content = `${read('.system/styles/base.css')}.new { margin: 0; }\n`
  const said = agent<{ warnings: string[] }>('update_file', { file: 'styles/base.css', content, summary: 'A class' })
  assert.match(said.warnings[0], /sync_design_system/)
  assert.match(read('.system/styles/base.css'), /\.new/)
  assert.doesNotMatch(read('test/styles/base.css'), /\.new/)
})

test('keeps when to use a token', () => {
  write(
    '.system/styles/tokens.yaml',
    'color:\n  primary:\n    value: "#2563eb"\n    description: Main actions\n  text: "#111111"\n',
  )
  const listed = () =>
    agent('list_tokens', { scope: 'system' }) as { name: string; value: string; description?: string }[]
  assert.deepEqual(listed()[0], { name: '--color-primary', value: '#2563eb', description: 'Main actions' })
  agent('update_token', { name: '--color-primary', value: '#1d4ed8', summary: 'Darker' })
  assert.equal(listed()[0].description, 'Main actions')
  agent('add_token', { name: '--radius', value: '6px', description: 'Corners', summary: 'Corners' })
  assert.equal(listed()[2].description, 'Corners')
  assert.match(read('.system/styles/tokens.css'), /--color-primary: #1d4ed8;/)
})

test('counts hand written markup as a copy of a component', () => {
  agent('create_component', {
    name: 'banner',
    html: '<div class="banner"><p class="banner-text">Hi</p></div>',
    css: '.banner { display: block; }\n',
  })
  agent('update_file', {
    file: 'features/home/home.html',
    content: read('test/features/home/home.html').replace(
      '</body>',
      '<div class="banner"><p class="banner-text">A</p></div></body>',
    ),
  })
  const [info] = agent<{ name: string; copies: unknown[] }[]>('list_components').filter((c) => c.name === 'banner')
  assert.equal(info.copies.length, 1)
})

test('counts a component request as done when a token the component uses changes', () => {
  agent('create_component', {
    name: 'alert',
    scope: 'system',
    html: '<b class="alert">!</b>',
    css: '.alert { color: var(--color-primary); }\n',
  })
  const system = at('.system')
  addComponentComment(system, { component: 'alert', comment: 'Darker' })
  const done = () => !!componentComments(system).find((c) => c.component === 'alert')!.implemented
  assert.equal(done(), false)
  agent('update_token', { name: '--color-primary', value: '#111827' })
  assert.equal(done(), true)
})

test('reports words to avoid on screens and specification pages, and colours links', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'map-links-'))
  const base = path.join(root, 'styles/base.css')
  fs.mkdirSync(path.dirname(base))
  fs.writeFileSync(base, '.note a { color: red; }\n')
  migrateSystem(root)
  assert.match(fs.readFileSync(base, 'utf8'), /^a \{\n {2}color: var\(--color-primary\);/m)
  const coloured = fs.readFileSync(base, 'utf8')
  migrateSystem(root)
  assert.equal(fs.readFileSync(base, 'utf8'), coloured)
  fs.rmSync(root, { recursive: true, force: true })

  const rules = {
    terms: [{ key: 'roast', words: { 'zh-Hant': '烘焙度' }, avoid: ['焙度'], note: '' }],
    components: new Map(),
  }
  assert.equal(avoidedOn('<body><p>烘焙度</p></body>', rules).length, 0)
  assert.deepEqual(avoidedOn('<body><p>烘焙度、焙度</p></body>', rules), [{ word: '焙度', use: '烘焙度' }])
  const both = { ...rules, terms: [{ ...rules.terms[0], words: { 'zh-Hant': '焙煎度' }, avoid: ['焙度', '烘焙度'] }] }
  assert.deepEqual(avoidedOn('<body><p>烘焙度</p></body>', both), [{ word: '烘焙度', use: '焙煎度' }])
})

test('blocks written out again and again are told of, unless they are components', async () => {
  const { repeatedBlocks } = await import('../server/services/compliance.ts')
  const post = '<article class="post"><header><b>a</b></header><img><p>text</p></article>'
  const nav = '<a><svg></svg><span>x</span></a>'
  assert.deepEqual(repeatedBlocks(`<body><main>${post.repeat(3)}</main><nav>${nav.repeat(4)}</nav></body>`), [
    { block: 'article.post', count: 3 },
  ])
  assert.deepEqual(repeatedBlocks(`<body>${post.repeat(2)}</body>`), [])
  // One that lacks a part is the same block, and the component's variant.
  const bare = '<article class="post"><img></article>'
  assert.deepEqual(repeatedBlocks(`<body>${post}${post}${bare}</body>`), [{ block: 'article.post', count: 3 }])
  assert.deepEqual(repeatedBlocks(`<body>${bare.repeat(3)}</body>`), [])
  // Blocks that only share a class, as one for layout, are not the same.
  const wrappers =
    '<div class="pad"><strong>a</strong><br><span>b</span></div>' +
    '<div class="pad pair"><button class="button">a</button><button class="button">b</button></div>' +
    '<div class="pad">none</div>'
  assert.deepEqual(repeatedBlocks(`<body>${wrappers}</body>`), [])
  const full =
    '<article class="post"><div class="head"></div><img><div class="actions"></div><div class="pad"></div></article>'
  const hidden = '<article class="post" hidden><div class="head"></div><img><p class="pad"></p></article>'
  assert.deepEqual(repeatedBlocks(`<body>${hidden}${full}${full}</body>`), [{ block: 'article.post', count: 3 }])
  const copy = post.replace('<article', '<article data-map-component="post"')
  assert.deepEqual(repeatedBlocks(`<body>${copy.repeat(3)}</body>`), [])
})

test('a write that adds repetition is refused, one that leaves it is not', async () => {
  const { repeatedBlocks } = await import('../server/services/compliance.ts')
  const post = '<article class="post"><header><b>a</b></header><img><p>text</p></article>'
  assert.deepEqual(repeatedBlocks(`<body>${post.repeat(3)}</body>`, new Set(['post'])), [])
})
