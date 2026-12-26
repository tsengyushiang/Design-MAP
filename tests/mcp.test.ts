import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import { unzipSync, zipSync } from 'fflate'
import type {
  ActivityCall,
  ActivityFailure,
  Comment,
  ComponentInfo,
  Interaction,
  SiteMap,
  ToolCall,
} from '../shared/types.ts'

const data = fs.mkdtempSync(path.join(os.tmpdir(), 'map-mcp-'))
process.env.DATA_DIR = data
const { runAction } = await import('../server/actions/index.ts')
const { handleMcp, newSession, outdated, withLayout } = await import('../server/routes/mcp.ts')
const { servePreview } = await import('../server/routes/preview.ts')
const { getState, prepareSystem, viewing } = await import('../server/services/workspace.ts')
const { listPrompts } = await import('../server/services/prompts.ts')
const { finished, partsOf } = await import('../shared/parts.ts')
const { exportProject, restoreProject } = await import('../server/services/archive.ts')
prepareSystem()

after(() => fs.rmSync(data, { recursive: true, force: true }))

const read = (file: string) => fs.readFileSync(path.join(data, 'shop', file), 'utf8')
const agent = <T = unknown>(action: string, args: object = {}) =>
  runAction(action, { prompt: '做一個使用者列表', replyingTo: '', project: 'shop', ...args }, 'mcp') as T
// Comments are written by people, in the app.
const comment = (args: object) => runAction('add_comment', args, 'app') as Comment
const idOf = (source: string, key: string) =>
  new RegExp(`<[^>]*data-map-key="${key}"[^>]*>`).exec(source)?.[0].match(/data-map-id="([^"]+)"/)?.[1]
const ids = (source: string) => [...source.matchAll(/data-map-id="([^"]+)"/g)].map((m) => m[1])

const page = (body: string, head = '') =>
  `<!doctype html><html><head><meta charset="utf-8"><title>t</title>${head}</head><body>${body}</body></html>\n`
const users = page(
  `<main class="card"><h1>Users</h1>
<button class="button" type="button" data-map-key="add">Add</button>
<button class="button" type="button">Sort</button>
<a href="../about/about.html" data-map-key="about">About</a>
<ul id="list"></ul></main>`,
  '<link rel="stylesheet" href="users.css">',
)
const script = `document.getElementById('list').innerHTML = '<li data-map-item="u1"><button data-map-key="remove">Delete</button></li>'\n`

test('takes no call without the message it is for', () => {
  assert.throws(() => runAction('list_projects', {}, 'mcp'), /prompt/)
  assert.throws(() => agent('create_project', { path: 'early', prompt: ' ' }), /prompt/)
  const { result } = handleMcp({ id: 3, method: 'tools/list' }) as {
    result: { tools: { name: string; inputSchema: { required: string[] } }[] }
  }
  assert.ok(result.tools.every((t) => !t.inputSchema.required.includes('prompt')))
})

test('takes a message once and its turn afterwards', () => {
  const call = (name: string, args: object) =>
    (
      handleMcp({ id: 4, method: 'tools/call', params: { name, arguments: args } }) as {
        result: { isError?: boolean; content: { text: string }[] }
      }
    ).result
  const turnIn = (result: { content: { text: string }[] }) => /^turn: (\w+)/.exec(result.content.at(-1)!.text)?.[1]
  const turn = turnIn(call('list_projects', { prompt: '只說一次', replyingTo: '要嗎？' }))!
  assert.ok(turn)
  assert.equal(turnIn(call('list_projects', { prompt: '只說一次', replyingTo: '要嗎？' })), turn)
  // Another message, as of another agent, keeps its own.
  const other = turnIn(call('list_projects', { prompt: '另一件事', replyingTo: '' }))
  assert.notEqual(other, turn)
  const later = call('list_projects', { turn })
  assert.deepEqual([later.isError, later.content.length], [undefined, 1])
  assert.match(call('list_projects', { turn: 'nothing' }).content[0].text, /Unknown turn.*prompt/)
  assert.match(call('list_projects', {}).content[0].text, /"prompt".*"turn"/)
  // A call that fails still names the turn.
  assert.ok(turnIn(call('read_file', { prompt: '失敗', replyingTo: '', project: 'none', file: 'a.css' })))
})

test('offers the new tools and none of the removed ones', () => {
  const { result } = handleMcp({ id: 1, method: 'tools/list' }) as { result: { tools: { name: string }[] } }
  const names = result.tools.map((t) => t.name)
  for (const name of ['import_project', 'delete_file', 'upload_asset']) assert.ok(names.includes(name), name)
  for (const name of ['set_kind', 'set_hidden', 'get_styles', 'save_styles']) assert.ok(!names.includes(name), name)
  const hello = handleMcp({ id: 2, method: 'initialize' }) as { result: { instructions: string } }
  assert.match(hello.result.instructions, /data-map-item/)
  assert.doesNotMatch(hello.result.instructions, /never JavaScript|No JavaScript/i)
})

test('imports a split project and its map in one call, with warnings', () => {
  const result = agent<{ screens: string[]; warnings: string[] }>('import_project', {
    project: 'shop',
    files: [
      { file: 'features/users/users.html', content: users },
      { file: 'features/users/users.js', content: script },
      { file: 'features/users/users.css', content: '#list { margin: 0; }\n' },
      { file: 'features/about/about.html', content: page('<p>About</p>') },
      { file: 'components/badge/badge.html', content: '<span class="badge">New</span>' },
      { file: 'components/badge/badge.css', content: '.badge { color: red; }\n' },
    ],
    map: {
      start: 'users',
      interactions: [
        { from: 'users', element: 'add', type: 'update', description: 'A row appears' },
        { from: 'users', element: 'about', type: 'navigate', to: 'about' },
        { from: 'users', element: '', key: 'remove', item: 'u1', type: 'update' },
        { from: 'users', element: 'ghost', type: 'update' },
      ],
    },
  })
  assert.deepEqual(result.screens, ['about', 'users'])
  assert.ok(
    result.warnings.some((w) => /button> "Sort" has no data-map-key/.test(w)),
    result.warnings.join('\n'),
  )
  assert.ok(result.warnings.some((w) => /Step i4: element ghost/.test(w)))
  const html = read('features/users/users.html')
  assert.match(html, /href="\.\.\/\.\.\/components\/button\/button\.css"/)
  assert.match(html, /src="users\.js"/)
  assert.ok(ids(html).length > 4 && new Set(ids(html)).size === ids(html).length)
  // Components it brought are the project's own.
  assert.ok(fs.existsSync(path.join(data, 'shop/project-components/badge/badge.css')))
  assert.ok(!fs.existsSync(path.join(data, '.system/components/badge')))
  const map = agent<SiteMap>('get_map', { detail: true })
  assert.deepEqual(
    map.interactions.map((i) => i.order),
    [1, 2, 3, 4],
  )
  assert.equal(map.interactions[0].element, idOf(html, 'add'))
  assert.deepEqual([map.interactions[2].key, map.interactions[2].item], ['remove', 'u1'])
  assert.deepEqual(
    map.interactions.map((i) => i.broken),
    [false, false, false, true],
  )
})

test('refuses an import that leaves the project or overwrites the design system', () => {
  for (const file of ['../x.html', 'styles/tokens.css', 'components/button/button.css']) {
    assert.throws(() => agent('import_project', { files: [{ file, content: '' }] }), file)
  }
  assert.throws(
    () => agent('import_project', { files: [{ file: 'features/a/a.html', content: page('<p style="x">a</p>') }] }),
    { code: 'screenStyleAttribute' },
  )
  assert.ok(!fs.existsSync(path.join(data, 'shop/features/a')))
})

test('accepts a project without a map', () => {
  const result = agent<{ warnings: string[] }>('import_project', {
    project: 'bare',
    files: [{ file: 'features/one/one.html', content: page('<p>One</p>') }],
  })
  assert.ok(result.warnings.some((w) => /no map/.test(w)))
  runAction('open_project', { path: 'shop' }, 'app')
})

test('writes scripts, keeps IDs by key and warns about keys and references', () => {
  const before = read('features/users/users.html')
  const add = idOf(before, 'add')!
  comment({ screen: 'users', elementId: add, comment: 'Green' })
  // Rewritten without IDs, with the buttons the other way round.
  const next = users
    .replace('<button class="button" type="button" data-map-key="add">Add</button>\n', '')
    .replace('</a>', '</a><button class="button" type="button" data-map-key="add">Add</button>')
  const moved = agent<{ warnings: string[] }>('update_file', { file: 'features/users/users.html', content: next })
  assert.equal(idOf(read('features/users/users.html'), 'add'), add)
  assert.ok(!moved.warnings.some((w) => /removed|no longer/.test(w)), moved.warnings.join('\n'))

  const removed = agent<{ warnings: string[] }>('update_file', {
    file: 'features/users/users.html',
    content: next.replace(/<button[^>]*data-map-key="add">Add<\/button>/, ''),
  })
  assert.ok(removed.warnings.some((w) => /"add" was removed/.test(w)))
  assert.ok(removed.warnings.some((w) => /Comment r1 points at/.test(w)))
  assert.ok(removed.warnings.some((w) => /Step i1 points at/.test(w)))
  const twice = agent<{ warnings: string[] }>('update_file', {
    file: 'features/users/users.html',
    content: next.replace('</a>', '</a><button data-map-key="add">More</button>'),
  })
  assert.ok(twice.warnings.some((w) => /"add" is used twice/.test(w)))
  agent('update_file', { file: 'features/users/users.html', content: next })
  const js = agent<{ warnings: string[] }>('update_file', {
    file: 'features/users/users.js',
    content: `${script}fetch('x')\n`,
  })
  assert.ok(js.warnings.some((w) => /double-clicked/.test(w)))
  agent('update_file', { file: 'features/users/users.js', content: script })
  agent('update_file', { file: 'assets/words.yaml', content: 'a: 1\n' })
})

test('creates feature folders, uploads assets and deletes files', () => {
  agent('create_screen', { name: 'settings', template: 'form' })
  for (const extension of ['html', 'css', 'js']) read(`features/settings/settings.${extension}`)
  assert.match(read('features/settings/settings.html'), /src="settings\.js"/)
  agent('upload_asset', { file: 'assets/dot.png', data: Buffer.from('png').toString('base64') })
  assert.equal(read('assets/dot.png'), 'png')
  assert.throws(() => agent('upload_asset', { file: 'assets/x.exe', data: '' }), { code: 'assetFileOnly' })
  assert.throws(() => agent('upload_asset', { file: 'assets/f.woff2', data: '' }), { code: 'fontFamilyNeeded' })
  agent('delete_file', { file: 'assets/dot.png' })
  agent('delete_file', { file: 'features/settings/settings.html' })
  assert.ok(!fs.existsSync(path.join(data, 'shop/features/settings')))
  assert.throws(() => agent('delete_file', { file: 'styles/tokens.css' }), { code: 'systemFile' })
})

test('keeps the token values of a project through a sync', () => {
  const css = () => read('styles/tokens.css')
  const system = () => fs.readFileSync(path.join(data, '.system', 'styles/tokens.css'), 'utf8')
  const before = system()
  agent('set_project_tokens', { values: [{ name: '--color-primary', value: '#123456' }] })
  assert.match(css(), /--color-primary: #123456;/)
  assert.equal(system(), before)
  const tokens = agent<{ name: string; value: string; system?: string }[]>('list_tokens')
  assert.ok(tokens.find((t) => t.name === '--color-primary')?.system)
  const synced = agent<{ changed: unknown[] }>('sync_design_system')
  assert.deepEqual(synced.changed, [])
  assert.match(css(), /--color-primary: #123456;/)

  const own = ':root { --color-primary: red; --mine: 1px }\n'
  assert.throws(() => agent('update_file', { file: 'features/users/own.css', content: own }), /set_project_tokens/)
  agent('update_file', { file: 'features/users/own.css', content: '.a { --color-primary: red }\n' })
  // One written before the rule stays, and is told of.
  fs.writeFileSync(path.join(data, 'shop', 'features/users/own.css'), own)
  agent('read_file', { file: 'features/users/own.css' })
  agent('update_file', { file: 'features/users/own.css', content: `${own}.b {}\n` })
  assert.match(JSON.stringify(agent('check_screens')), /"code":"rootToken"/)
  agent('delete_file', { file: 'features/users/own.css' })

  agent('set_project_tokens', { remove: ['--color-primary'] })
  assert.equal(css(), before)
})

test('creates components and lets every copy follow, by key', () => {
  const dialog = (buttons: string) => `<div class="choice"><h2 data-map-prop="title">Sure?</h2>${buttons}</div>`
  const save = '<button type="button" data-map-key="save">Save</button>'
  const cancel = '<button type="button" data-map-key="cancel">Cancel</button>'
  const made = agent<{ warnings: string[] }>('create_component', {
    name: 'choice',
    html: dialog(save + cancel),
    css: '.choice { margin: 0; }\n.choice button:hover { color: red; }\n',
    js: '/* none */\n',
    description: 'Asks to confirm',
    summary: 'A confirm dialog',
  })
  assert.deepEqual(made.warnings, [])
  agent('insert_component', { name: 'choice', screen: 'users' })
  agent('insert_component', { name: 'choice', screen: 'about' })
  let html = read('features/users/users.html')
  assert.match(html, /<div[^>]*data-map-component="choice"/)
  assert.match(html, /<div[^>]*data-map-component-version="1"/)
  assert.match(html, /project-components\/choice\/choice\.js/)
  const saveId = idOf(html, 'save')!
  // Words the page chose for a prop stay.
  agent('update_file', { file: 'features/users/users.html', content: html.replace('>Sure?<', '>Delete user?<') })
  comment({ screen: 'users', elementId: saveId, comment: 'Bigger' })

  const swapped = agent<{ warnings: string[] }>('update_component', {
    name: 'choice',
    html: dialog(cancel + save),
    summary: 'Swapped',
  })
  assert.deepEqual(swapped.warnings, [])
  html = read('features/users/users.html')
  assert.equal(idOf(html, 'save'), saveId)
  assert.ok(html.indexOf('data-map-key="cancel"') < html.indexOf('data-map-key="save"'))
  assert.match(html, />Delete user\?</)
  assert.match(html, /data-map-component-version="2"/)
  assert.match(read('features/about/about.html'), /data-map-component-version="2"/)

  const lost = agent<{ warnings: string[] }>('update_component', {
    name: 'choice',
    html: dialog(cancel),
    summary: 'No save',
  })
  assert.ok(lost.warnings.some((w) => /"save" was removed/.test(w)))
  assert.ok(lost.warnings.some((w) => /Comment r\d+ points at/.test(w)))

  const [info] = agent<ComponentInfo[]>('list_components').filter((c) => c.name === 'choice')
  assert.deepEqual(info.states, ['default', 'hover'])
  assert.equal(info.description, 'Asks to confirm')
  assert.equal(info.copies.length, 2)
  // What the app tags a copy on its screen by.
  assert.ok(info.copies.every((c) => c.id && c.screen && 'variant' in c))
  assert.match(agent<{ js: string }>('get_component', { name: 'choice' }).js, /none/)
  assert.match(read('project-components/choice/choice.js'), /none/)
})

test('gives each copy of a modal its own id', () => {
  const first = agent<{ id: string }>('insert_component', { name: 'modal', screen: 'about' })
  const second = agent<{ id: string }>('insert_component', { name: 'modal', screen: 'about' })
  assert.deepEqual([first.id, second.id], ['modal', 'modal-2'])
  const html = read('features/about/about.html')
  assert.match(html, /id="modal-2"/)
  const twice = agent<{ warnings: string[] }>('update_file', {
    file: 'features/about/about.html',
    content: html.replace('id="modal-2"', 'id="modal"'),
  })
  assert.ok(twice.warnings.some((w) => /used twice/.test(w)))
})

test('records steps and returns their problems', () => {
  const made = agent<{ ids: string[]; warnings: string[] }>('add_interaction', {
    from: 'users',
    element: 'about',
    type: 'navigate',
    to: 'about',
    trigger: 'hover',
    notes: 'Shows a hint',
    order: 9,
  })
  assert.deepEqual(made.warnings, [])
  const changed = agent<{ warnings: string[] }>('update_interaction', { id: made.ids[0], element: 'nothing' })
  assert.equal(changed.warnings.length, 1)
  assert.equal(agent<SiteMap>('get_map', { detail: true }).interactions.at(-1)!.notes, 'Shows a hint')
  agent('delete_interaction', { id: made.ids[0] })
})

test('takes comments on steps and components, with how to see them again', () => {
  const onStep = comment({ step: 'i2', comment: 'Say more' })
  assert.equal(onStep.screen, 'users')
  const frozen = { trail: [{ id: 'el-1' }], hover: { id: 'el-2' } }
  const held = comment({ screen: 'users', comment: 'Menu', state: 'hover focus', frozen })
  assert.deepEqual(held.frozen, frozen)
  const onComponent = comment({
    component: 'button',
    variant: 'danger',
    state: 'hover',
    key: 'button',
    comment: 'Darker',
  })
  assert.equal(onComponent.id, 'c1')
  // Not listed for agents before it is taken.
  assert.ok(!agent<Comment[]>('list_comments').some((c) => c.id === 'c1'))
  const prompt = agent<string>('get_prompt', {})
  assert.match(prompt, /About: step i2: click/)
  assert.match(prompt, /Component: components\/button\//)
  assert.match(prompt, /data-map-key/)
  assert.doesNotMatch(prompt, /Do not add JavaScript|never JavaScript/)
  agent('update_component', { name: 'button', css: '.button { color: blue; }\n', summary: 'Blue' })
  assert.equal(agent<Comment[]>('list_comments').find((c) => c.id === 'c1')!.status, 'resolved')
  assert.throws(() => agent('update_comment_status', { id: 'c1', status: 'resolved' }), /Unknown action/i)
})

test('reports everything wrong with a project', () => {
  agent('update_file', {
    file: 'features/about/about.html',
    content: page('<p>About</p><img src="/x.png"><a href="gone.html" data-map-key="g">Gone</a>'),
  })
  const found = agent<Record<string, { code: string; message: string }[]>>('check_screens')
  const codes = found.about.map((p) => p.code)
  for (const code of ['absolutePath', 'missingFile', 'noStep']) assert.ok(codes.includes(code), code)
  assert.ok(found.about.every((p) => p.message))
})

test('shows a message as done once its agent says so', () => {
  const say = <T = unknown>(action: string, args: object = {}) => agent<T>(action, { prompt: '改好了嗎', ...args })
  say('report_done', { summary: ' 購物車改好了 ' })
  const last = getState().prompts.at(-1)!.calls.at(-1)!
  assert.deepEqual([last.tool, last.label], ['report_done', '購物車改好了'])
  const context = say<{ prompts: { done?: string }[] }>('get_context')
  assert.equal(context.prompts.at(-1)!.done, '購物車改好了')
  assert.throws(() => say('report_done', { summary: ' ' }))
})

test('notes the comments a call carried out', () => {
  agent('create_project', { path: 'marks' })
  runAction('open_project', { path: 'marks' }, 'app')
  const home = fs.readFileSync(path.join(data, 'marks/features/home/home.html'), 'utf8')
  const { id } = comment({ screen: 'home', elementId: idOf(home, 'primary'), comment: '按鈕大一點' })
  const edits = [{ old: 'data-map-key="primary"', new: `data-map-key="primary" data-map-rev="${id}"` }]
  agent('edit_file', { project: 'marks', prompt: '做註解', file: 'features/home/home.html', edits })
  assert.deepEqual(getState().prompts.at(-1)!.calls.at(-1)!.comments, [id])
  runAction('open_project', { path: 'shop' }, 'app')
})

test('keeps what was done to the design system apart from the projects', () => {
  const say = (action: string, args: object = {}) => agent(action, { prompt: '改規範', ...args })
  say('list_files')
  assert.ok(!getState().systemPrompts.some((r) => r.prompt === '改規範'))
  say('save_terminology', { yaml: 'save:\n  en: Save\n' })
  say('report_done', { summary: '用詞改好了' })
  const record = getState().systemPrompts.at(-1)!
  assert.deepEqual([record.prompt, record.files], ['改規範', []])
  assert.deepEqual(
    record.calls.map((c) => c.tool),
    ['save_terminology', 'report_done'],
  )
  assert.deepEqual(record.calls[0].system, ['terminology.yaml'])
})

test('tells what of the design system a project has not taken over', () => {
  agent('create_project', { path: 'late' })
  const behind = () => viewing('late', getState).behind
  assert.deepEqual(behind(), [])
  agent('create_component', { name: 'stepper', html: '<div class="stepper">1</div>', scope: 'system' })
  assert.deepEqual(behind(), [{ kind: 'component', name: 'stepper', change: 'added' }])
  agent('sync_design_system', { project: 'late' })
  assert.deepEqual(behind(), [])
  const call = viewing('late', getState).prompts.at(-1)!.calls.at(-1)!
  assert.deepEqual(call.synced, [{ kind: 'component', name: 'stepper', change: 'added' }])
  agent('save_terminology', { yaml: 'stop:\n  en: Stop\n  zh-Hant: 停止\n' })
  const words = { en: 'Stop', 'zh-Hant': '停止' }
  assert.deepEqual(behind().find((i) => i.name === 'stop')!.words, words)
  // A removed one is still known by its word.
  assert.ok(behind().find((i) => i.change === 'removed' && i.kind === 'term')!.words)
})

test('keeps a message one record by its turn, and the same words later another', () => {
  const call = (name: string, args: object) =>
    (
      handleMcp({ id: 9, method: 'tools/call', params: { name, arguments: { project: 'shop', ...args } } }) as {
        result: { content: { text: string }[] }
      }
    ).result.content.at(-1)!.text
  const said = { prompt: '幫我抓註解照著做', replyingTo: '' }
  const records = () => getState().prompts.filter((r) => r.prompt === said.prompt)
  const turn = () => /^turn: (\w+)/.exec(call('list_files', said))![1]
  const first = turn()
  assert.equal(turn(), first)
  call('report_done', { turn: first, summary: '做好了' })
  // A fix after the report, by its turn, belongs to it.
  call('list_files', { turn: first })
  assert.equal(records().length, 1)
  const second = turn()
  assert.notEqual(second, first)
  assert.equal(records().length, 2)
  call('list_files', { turn: first })
  call('list_files', { turn: second })
  assert.deepEqual(
    records().map((r) => [r.turn, r.calls.length]),
    [
      [first, 5],
      [second, 2],
    ],
  )
})

test('changes a part of a component without sending the rest', () => {
  agent('create_project', { path: 'parts' })
  const at = <T = unknown>(action: string, args: object = {}) => agent<T>(action, { project: 'parts', ...args })
  at('create_component', { name: 'pill', html: '<b class="pill">1</b>', css: '.pill { color: red; }\n' })
  const edits = [{ part: 'css', old: 'red', new: 'blue' }]
  at('update_component', { name: 'pill', edits })
  assert.deepEqual(at('get_component', { name: 'pill', parts: ['css'] }), {
    name: 'pill',
    css: '.pill { color: blue; }\n',
  })
  assert.throws(() => at('update_component', { name: 'pill', edits }), { code: 'editNotFound' })
})

test('gives a starting kit and takes several steps and tokens in one call', () => {
  const kit = agent<{ tokens: Record<string, string>; files: string[] }>('create_project', { path: 'kit' })
  assert.ok(kit.tokens['--color-primary'] && kit.files.includes('features/home/home.html'))
  const at = <T = unknown>(action: string, args: object = {}) => agent<T>(action, { project: 'kit', ...args })
  const added = at<{ ids: string[]; warnings: string[] }>('add_interaction', {
    from: 'home',
    steps: [
      { element: 'primary', type: 'update' },
      { element: 'primary', type: 'update', key: 'remove', items: ['a', 'b'] },
    ],
  })
  assert.equal(added.ids.length, 3)
  assert.throws(() => at('add_interaction', { from: 'home', steps: [{ element: 'primary', type: 'update' }, {}] }))
  assert.equal(at<SiteMap>('get_map', { detail: true }).interactions.length, 3)
  const value = kit.tokens['--color-primary']
  assert.throws(() =>
    at('update_token', {
      tokens: [
        { name: '--color-primary', value: '#000' },
        { name: '--no', value: '1' },
      ],
    }),
  )
  at('update_token', { tokens: [{ name: '--color-primary', value }] })
  assert.ok(runAction('list_tokens', { prompt: 'x', replyingTo: '', scope: 'system' }, 'mcp'))
})

test('tells what a new screen holds, and links its files again after a rewrite', () => {
  agent('create_project', { path: 'linked' })
  const at = <T = unknown>(action: string, args: object = {}) => agent<T>(action, { project: 'linked', ...args })
  const made = at<{ file: string; content: string }>('create_screen', { name: 'done' })
  assert.match(made.content, /href="done\.css"/)
  assert.match(made.content, /src="done\.js" defer/)
  at('update_file', { file: made.file, content: page('<p>Done</p>') })
  const source = fs.readFileSync(path.join(data, 'linked', made.file), 'utf8')
  assert.match(source, /href="done\.css"/)
  assert.match(source, /src="done\.js"/)
})

test('changes the design system without a project, and records it there', () => {
  const by = <T = unknown>(action: string, args: object = {}) =>
    runAction(action, { prompt: '改主色', replyingTo: '', ...args }, 'mcp') as T
  const { value } = (by('list_tokens', { scope: 'system' }) as { name: string; value: string }[])[0]
  const { name } = (by('list_tokens', { scope: 'system' }) as { name: string }[])[0]
  by('update_token', { name, value })
  by('report_done', { summary: '改好了' })
  const record = getState().systemPrompts.find((r) => r.prompt === '改主色')!
  assert.deepEqual(
    record.calls.map((c) => c.tool),
    ['update_token', 'report_done'],
  )
  assert.throws(() => by('create_component', { name: 'x', html: '<b>x</b>' }), { code: 'projectNeeded' })
})

test('lists screens in the entry point by title, start first, in their language', () => {
  agent('create_project', { path: 'entry' })
  const zh = (title: string) =>
    `<!doctype html><html lang="zh-Hant"><head><title>${title}</title></head><body></body></html>\n`
  const at = (action: string, args: object) => agent(action, { project: 'entry', ...args })
  at('update_file', { file: 'features/home/home.html', content: zh('首頁') })
  at('update_file', { file: 'features/about/about.html', content: zh('關於') })
  const index = fs.readFileSync(path.join(data, 'entry/index.html'), 'utf8')
  assert.match(index, /<html lang="zh-Hant">/)
  assert.ok(index.indexOf('>首頁</a>') > 0 && index.indexOf('>首頁</a>') < index.indexOf('>關於</a>'))
})

test('writes a new screen with what is given, linked', () => {
  agent('create_project', { path: 'given' })
  const at = <T = unknown>(action: string, args: object = {}) => agent<T>(action, { project: 'given', ...args })
  const made = at<{ content?: string; warnings: string[] }>('create_screen', {
    name: 'pay',
    html: '<main><h1>Pay</h1></main>',
    css: 'main { margin: 0; }\n',
    js: '// pay\n',
  })
  assert.equal(made.content, undefined)
  const read = (file: string) => fs.readFileSync(path.join(data, 'given/features/pay', file), 'utf8')
  assert.match(read('pay.html'), /href="pay\.css"[\s\S]*src="pay\.js" defer[\s\S]*<h1[^>]*>Pay/)
  assert.equal(read('pay.css'), 'main { margin: 0; }\n')
  assert.throws(() => at('create_screen', { name: 'bad', html: '<p style="color:red">x</p>' }))
  assert.ok(!fs.existsSync(path.join(data, 'given/features/bad')))
})

test('tells which pages still show a word to avoid', () => {
  agent('create_project', { path: 'worded' })
  const avoided = () => viewing('worded', getState).avoided
  agent('update_file', { project: 'worded', file: 'spec/index.html', content: page('<p>Abort</p>') })
  agent('save_terminology', { yaml: 'cancel:\n  en: Cancel\n  avoid: [Abort]\n' })
  agent('sync_design_system', { project: 'worded' })
  assert.deepEqual(avoided(), [{ file: 'spec/index.html', word: 'Abort', use: 'Cancel' }])
  agent('update_file', { project: 'worded', file: 'spec/index.html', content: page('<p>Cancel</p>') })
  assert.deepEqual(avoided(), [])
})

test('records each message with the calls made for it and the files they changed', () => {
  const say = <T = unknown>(prompt: string, action: string, args: object = {}) => agent<T>(action, { prompt, ...args })
  const last = () => getState().prompts.at(-1)!
  const count = getState().prompts.length
  say('改標題', 'read_file', { file: 'features/about/about.html' })
  assert.deepEqual([last().prompt, last().files, last().calls.length], ['改標題', [], 1])
  const about = read('features/about/about.html')
  say('改標題', 'update_file', { file: 'features/about/about.html', content: about.replace('About<', 'About us<') })
  say('改標題', 'update_file', { file: 'features/about/about.css', content: 'p { margin: 0; }\n' })
  assert.equal(getState().prompts.length, count + 1)
  assert.deepEqual(
    last().calls.map((c) => c.tool),
    ['read_file', 'update_file', 'update_file'],
  )
  assert.ok(last().files.includes('features/about/about.css'), last().files.join())
  say('再改一次', 'update_file', { file: 'spec/about.html', content: '<title>About</title><p>A shop back office.</p>' })
  assert.equal(getState().prompts.length, count + 2)
  const context = say<{ spec: { title: string }[]; prompts: { prompt: string }[] }>('接手', 'get_context')
  assert.ok(context.spec.some((s) => s.title === 'About'))
  assert.equal(context.prompts.at(-2)!.prompt, '改標題')
  assert.throws(() => say('看', 'read_file', { file: 'features/home/home.html' }), /no file/)
})

test('keeps failed calls apart from the ones that count', () => {
  const failures = () => runAction('get_failures', {}, 'app') as ActivityFailure[]
  const calls = () => getState().prompts.flatMap((r) => r.calls).length
  const before = [failures().length, calls()]
  assert.throws(() => agent('read_file', { prompt: '看一下', file: 'nope.html' }), /no file/)
  // Refused for the shape of its arguments, before anything runs.
  assert.throws(() => agent('update_file', { prompt: '看一下', file: 'a.css', content: 5 }), /Invalid input/)
  assert.deepEqual(
    failures()
      .slice(before[0])
      .map((f) => [f.tool, f.target, f.prompt]),
    [
      ['read_file', 'nope.html', '看一下'],
      ['update_file', 'a.css', '看一下'],
    ],
  )
  assert.equal(calls(), before[1])
  agent('list_files', { prompt: '看一下' })
  assert.equal(failures().at(-1)!.message, getState().prompts.at(-1)!.id)
  assert.ok(getState().failedAt)
})

test('tells an agent once of a new comment, and counts it taken when fetched', () => {
  const call = (name: string, args: object = {}) =>
    (
      handleMcp({
        id: 9,
        method: 'tools/call',
        params: { name, arguments: { prompt: 'x', replyingTo: '', project: 'shop', ...args } },
      }) as {
        result: { content: { text: string }[] }
      }
    ).result.content.map((c) => c.text)
  call('get_prompt')
  const { id } = runAction('add_comment', { screen: 'about', comment: '字大一點' }, 'app') as { id: string }
  assert.ok(!call('list_comments')[0].includes('字大一點'))
  assert.match(call('list_files')[1], /added 1 comment/)
  // The answer and the turn.
  assert.equal(call('list_files').length, 2)
  assert.match(call('get_prompt')[0], /字大一點/)
  assert.equal(call('get_prompt')[0], 'No comments are waiting')
  const state = () => getState().comments.find((c) => c.id === id)
  runAction('open_project', { path: 'shop' }, 'app')
  assert.deepEqual([state()!.status, !!state()!.implemented], ['resolved', false])
  // Others have changed it since it was last written here.
  agent('read_file', { file: 'features/about/about.html' })
  const about = read('features/about/about.html')
  agent('update_file', {
    file: 'features/about/about.html',
    content: about.replace('</body>', `<p data-map-rev="${id}">Larger</p></body>`),
  })
  assert.equal(state()!.implemented, true)
})

test('leaves the copies of the design system out of what a new project changed', () => {
  const made = { prompt: '做一個新系統', project: 'fresh' }
  agent('create_project', { ...made, path: 'fresh' })
  agent('create_screen', { ...made, name: 'login', template: 'form' })
  runAction('open_project', { path: 'fresh' }, 'app')
  // The copies of the design system are not listed as changes.
  const { files } = getState().prompts.at(-1)!
  assert.ok(
    files.includes('features/login/login.html') && !files.some((f) => /^(components|styles)\//.test(f)),
    files.join(),
  )
  runAction('open_project', { path: 'shop' }, 'app')
})

test('keeps what a short answer was answering', () => {
  const answer = (replyingTo: string) => agent('list_files', { prompt: '好', replyingTo })
  assert.throws(() => agent('list_files', { replyingTo: undefined }), /replyingTo/)
  const count = getState().prompts.length
  answer('要把按鈕改大嗎？')
  answer('要把按鈕改大嗎？')
  answer('要加搜尋嗎？')
  assert.equal(getState().prompts.length, count + 2)
  assert.equal(getState().prompts.at(-1)!.replyingTo, '要加搜尋嗎？')
  const context = agent<{ prompts: { replyingTo?: string }[] }>('get_context')
  assert.ok(context.prompts.some((p) => p.replyingTo === '要把按鈕改大嗎？'))
})

test('fills the words of an inserted copy and says what it added', () => {
  const added = agent<{ elements: { elementId: string; key: string }[] }>('insert_component', {
    name: 'modal',
    screen: 'about',
    words: { title: '刪除 <這筆>' },
  })
  assert.match(read('features/about/about.html'), /刪除 &lt;這筆>/)
  assert.ok(added.elements.some((e) => e.key === 'close' && e.elementId.startsWith('el-')))
})

test('changes the project an agent names, whatever the app shows', () => {
  runAction('create_project', { path: 'other' }, 'app')
  assert.equal(getState().name, 'other')
  agent('update_file', { file: 'spec/shop.html', content: '<title>Shop</title><p>Only for the shop</p>' })
  assert.ok(!getState().spec.some((s) => s.file === 'spec/shop.html'))
  assert.equal(getState().name, 'other')
  assert.ok(fs.existsSync(path.join(data, 'shop/spec/shop.html')))

  // Making a project does not move the app either, and every call has to name one.
  agent('create_project', { path: 'third' })
  assert.equal(getState().name, 'other')
  assert.throws(() => runAction('list_files', { prompt: 'x', replyingTo: '' }, 'mcp'), /Name the project/)
  assert.throws(() => agent('list_files', { project: 'nowhere' }), /There is no project/)
  runAction('open_project', { path: 'shop' }, 'app')
})

test('asks for every screen to be in the specification, with links that lead somewhere', () => {
  agent('create_project', { path: 'specced' })
  const at = (action: string, args: object = {}) =>
    agent<Record<string, { code: string }[]>>(action, { project: 'specced', ...args })
  assert.equal(at('check_screens').spec, undefined)
  at('create_screen', { name: 'cart' })
  assert.deepEqual(
    at('check_screens').spec.map((p) => p.code),
    ['noSpec'],
  )
  at('update_file', {
    file: 'spec/cart.html',
    content: '<title>Cart</title><a href="../features/cart/cart.html">Cart</a>',
  })
  assert.equal(at('check_screens').spec, undefined)
  at('rename_screen', { name: 'cart', to: 'basket' })
  assert.match(fs.readFileSync(path.join(data, 'specced/spec/cart.html'), 'utf8'), /features\/basket\/basket\.html/)
  const gone = agent<{ warnings: string[] }>('delete_screen', { project: 'specced', name: 'basket' })
  assert.match(gone.warnings.join(), /spec\/cart\.html.*basket\.html does not exist/)
})

test('lists a screen under the folder its page names', () => {
  agent('create_project', { path: 'grouped' })
  const html = fs.readFileSync(path.join(data, 'grouped/features/home/home.html'), 'utf8')
  const content = html.replace('<title>', '<meta name="map:group" content=" Shop / Orders ">\n  <title>')
  agent('update_file', { project: 'grouped', file: 'features/home/home.html', content })
  const map = agent<{ screens: { group?: string }[] }>('get_map', { project: 'grouped' })
  assert.equal(map.screens[0].group, 'Shop/Orders')
})

test('inserts a table whose source leaves out <tbody>', () => {
  agent('create_project', { path: 'tables' })
  agent('insert_component', { project: 'tables', name: 'table', screen: 'home' })
  const html = fs.readFileSync(path.join(data, 'tables/features/home/home.html'), 'utf8')
  assert.match(html, /<table[^>]*data-map-component="table"/)
  assert.match(html, /<tr [^>]*data-map-id=/)
  assert.doesNotMatch(html, /<tbody/)
})

test('lets the specification run ahead of the screens and be commented on', () => {
  agent('create_project', { path: 'ahead' })
  const page =
    '<!doctype html>\n<html><head><title>Cart</title></head><body><h1>Cart</h1>' +
    '<a href="../features/cart/cart.html">screen</a></body></html>'
  const written = agent<{ warnings: string[] }>('update_file', {
    project: 'ahead',
    file: 'spec/cart.html',
    content: page,
  })
  assert.deepEqual(written.warnings, [])
  assert.match(fs.readFileSync(path.join(data, 'ahead/spec/cart.html'), 'utf8'), /<h1 data-map-id=/)
  runAction('open_project', { path: 'ahead' }, 'app')
  comment({ screen: 'spec/cart.html', comment: 'Say what an empty cart shows' })
  const prompt = agent<string>('get_prompt', { project: 'ahead' })
  assert.match(prompt, /Specification page: spec\/cart\.html/)
})

test('shows each page of the app the project its address names', () => {
  agent('create_project', { path: 'mine' })
  agent('create_project', { path: 'yours' })
  const shown = (name: string) => viewing(name, () => getState().name)
  assert.deepEqual([shown('mine'), shown('yours'), shown('gone')], ['mine', 'yours', ''])
})

test('takes over the name of a folder that holds only what a removed project left', () => {
  fs.mkdirSync(path.join(data, 'leftover/.map'), { recursive: true })
  fs.writeFileSync(path.join(data, 'leftover/index.html'), '<p>old</p>')
  agent('create_project', { path: 'leftover' })
  assert.ok(fs.existsSync(path.join(data, 'leftover/features/home/home.html')))
})

test('takes comments on the tokens of the design system and sees them carried out', () => {
  const made = comment({
    component: '~tokens',
    variant: 'default',
    key: '--color-primary',
    comment: 'Darker',
    scope: 'system',
  })
  const prompt = agent<string>('get_prompt', { ids: [made.id] })
  assert.match(prompt, /Design tokens of the design system/)
  assert.match(prompt, /data-map-key="--color-primary"/)
  const state = () => getState().componentComments.find((c) => c.id === made.id)!
  assert.equal(state().implemented, undefined)
  agent('update_token', { name: '--color-primary', value: '#123456' })
  assert.equal(state().implemented, true)
})

test('takes a request for a first component of a project', () => {
  agent('create_project', { path: 'no-parts' })
  runAction('open_project', { path: 'no-parts' }, 'app')
  const made = comment({ component: '~own', comment: 'A navigation bar' })
  assert.match(made.id, /^p/)
  assert.match(agent<string>('get_prompt', { project: 'no-parts', ids: [made.id] }), /create_component/)
  const state = () => viewing('no-parts', () => getState().projectComponentComments.find((c) => c.id === made.id)!)
  assert.equal(state().implemented, undefined)
  agent('create_component', { project: 'no-parts', name: 'site-nav', html: '<nav class="site-nav">Home</nav>' })
  assert.equal(state().implemented, true)
})

test('moves a whole project in one file, records and all', () => {
  agent('create_project', { path: 'kept' })
  const at = (name: string) => path.join(data, name)
  runAction('open_project', { path: 'kept' }, 'app')
  comment({ component: '~own', comment: 'A footer' })
  const archive = exportProject(at('kept'))
  restoreProject(at('moved'), archive)
  for (const file of ['features/home/home.html', 'styles/tokens.css', '.map/comments.json', '.map/prompts.json']) {
    assert.deepEqual(fs.readFileSync(path.join(at('moved'), file)), fs.readFileSync(path.join(at('kept'), file)))
  }
  restoreProject(at('light'), exportProject(at('kept'), { records: false }))
  assert.equal(fs.existsSync(path.join(at('light'), '.map/prompts.json')), false)
  assert.equal(fs.existsSync(path.join(at('light'), '.map/comments.json')), true)
  assert.throws(() => restoreProject(at('kept'), archive), /already has files/)
  const escaping = zipSync({ '.map/export.json': new Uint8Array(), 'features/../../out.txt': new Uint8Array() })
  assert.throws(() => restoreProject(at('bad'), escaping), /outside the project/)
  assert.throws(() => restoreProject(at('bad'), new Uint8Array([1, 2, 3])), /not a project file/)
  assert.equal(fs.existsSync(at('bad')), false)
})

test('takes the comments on the design system along, once', () => {
  const system = path.join(data, '.system', '.map', 'comments.json')
  const all = () => JSON.parse(fs.readFileSync(system, 'utf8')) as Comment[]
  const made = comment({ component: 'button', comment: 'Rounder, kept in the file' })
  const archive = exportProject(path.join(data, 'kept'))
  fs.writeFileSync(system, JSON.stringify(all().filter((c) => c.id !== made.id)))
  restoreProject(path.join(data, 'sys-one'), archive)
  restoreProject(path.join(data, 'sys-two'), archive)
  assert.equal(all().filter((c) => c.comment === made.comment).length, 1)
  assert.equal(fs.existsSync(path.join(data, 'sys-one', '.map', 'system.json')), false)
  // A component the system lacks comes along with its comment.
  fs.rmSync(path.join(data, '.system', 'components', 'button'), { recursive: true })
  restoreProject(path.join(data, 'sys-three'), archive)
  assert.ok(fs.existsSync(path.join(data, '.system', 'components', 'button', 'button.html')))
})

test('records the message of a turn and edits parts of a file, all or nothing', () => {
  runAction('open_project', { path: 'shop' }, 'app')
  const sent = handleMcp({
    id: 5,
    method: 'tools/call',
    params: { name: 'get_context', arguments: { prompt: '把標題改掉', replyingTo: '', project: 'shop' } },
  }) as { result: { content: { text: string }[] } }
  const turn = /^turn: (\w+)/.exec(sent.result.content.at(-1)!.text)![1]
  const edit = (file: string, edits: { old: string; new: string }[]) =>
    runAction('edit_file', { turn, project: 'shop', file, edits }, 'mcp') as { warnings: string[] }
  agent('update_file', { file: 'features/about/about.css', content: 'p { margin: 0; }\nh1 { margin: 0; }\n' })
  edit('features/about/about.css', [{ old: 'p { margin: 0; }', new: 'p { margin: 1px; }' }])
  assert.match(read('features/about/about.css'), /1px/)
  assert.equal(getState().prompts.at(-1)!.prompt, '把標題改掉')
  const before = read('features/about/about.css')
  const fails = (old: string, code: string) =>
    assert.throws(
      () =>
        edit('features/about/about.css', [
          { old: '1px', new: '2px' },
          { old, new: '' },
        ]),
      { code },
    )
  fails('gone', 'editNotFound')
  fails('margin', 'editNotOnce')
  assert.equal(read('features/about/about.css'), before)
  assert.throws(() => edit('styles/tokens.css', [{ old: 'a', new: 'b' }]), { code: 'systemFile' })
  assert.throws(() => edit('features/about/about.html', [{ old: '</body>', new: '<p style="x">a</p></body>' }]), {
    code: 'screenStyleAttribute',
  })
})

test('gives each page a revision of its own', () => {
  runAction('open_project', { path: 'shop' }, 'app')
  const revisions = () => getState().pageRevisions
  const [users, about] = ['features/users/users.html', 'features/about/about.html']
  const before = revisions()
  agent('read_file', { file: 'features/about/about.css' })
  agent('update_file', { file: 'features/about/about.css', content: 'p { margin: 2px; }\n' })
  assert.equal(revisions()[users], before[users])
  assert.notEqual(revisions()[about], before[about])
  const now = revisions()
  fs.writeFileSync(path.join(data, 'shop/styles/base.css'), 'body { margin: 3px; }\n')
  assert.notEqual(revisions()[users], now[users])
})

test('inserts HTML in words as markup and refuses to lose what a button does', () => {
  agent('create_project', { path: 'words' })
  const add = (words: Record<string, string>) =>
    agent<{ id: string; elements: { key: string }[] }>('insert_component', {
      project: 'words',
      name: 'modal',
      screen: 'home',
      words,
    })
  const page = () => fs.readFileSync(path.join(data, 'words/features/home/home.html'), 'utf8')
  const before = page()
  assert.throws(() => add({ actions: 'OK' }), { code: 'wordsDrop' })
  assert.throws(() => add({ actions: '<button type="button">Go</button>' }), { code: 'wordsDrop' })
  assert.throws(() => add({ body: '<p style="x">a</p>' }), { code: 'screenStyleAttribute' })
  assert.equal(page(), before)
  const made = add({
    title: 'Use <name>',
    actions: '<button type="button" data-close>Cancel</button><button type="button">Delete</button>',
  })
  assert.match(page(), /Use &lt;name>/)
  assert.match(page(), /<button[^>]*data-close[^>]*data-map-id=/)
  assert.deepEqual(
    made.elements.map((e) => e.key),
    [made.id, 'close', 'delete'],
  )
})

test('shows the last failure, but not one for a turn the server forgot', () => {
  runAction('open_project', { path: 'shop' }, 'app')
  assert.throws(() => agent('read_file', { file: 'gone.css' }), /no file/)
  const { failure } = getState()
  assert.deepEqual([failure!.tool, failure!.target], ['read_file', 'gone.css'])
  assert.throws(() => runAction('list_files', { turn: 'old', project: 'shop' }, 'mcp'), /Unknown turn/)
  assert.deepEqual(getState().failure, failure)
})

test('tells repeated static elements apart by their item', () => {
  agent('create_project', { path: 'items' })
  const at = <T = unknown>(action: string, args: object = {}) => agent<T>(action, { project: 'items', ...args })
  const row = (item: string) => `<li data-map-item="${item}"><a href="other.html" data-map-key="view">View</a></li>`
  at('update_file', { file: 'features/home/home.html', content: page(`<ul>${row('a')}${row('b')}${row('c')}</ul>`) })
  const source = () => fs.readFileSync(path.join(data, 'items/features/home/home.html'), 'utf8')
  const [a, b, c] = [...source().matchAll(/<a [^>]*data-map-id="([^"]+)"/g)].map((m) => m[1])
  type Saved = { interaction: Interaction; warnings: string[] }
  const add = (args: object): Saved => {
    const { ids, warnings } = at<{ ids: string[]; warnings: string[] }>('add_interaction', {
      from: 'home',
      type: 'update',
      ...args,
    })
    return {
      interaction: at<SiteMap>('get_map', { detail: true }).interactions.find((i) => i.id === ids[0])!,
      warnings,
    }
  }
  const first = add({ element: 'view', item: 'b' }).interaction
  assert.deepEqual([first.element, first.item], [b, 'b'])
  // By ID, the item is that of the element.
  const second = add({ element: c }).interaction
  assert.deepEqual([second.element, second.item], [c, 'c'])
  const missing = () =>
    at<Record<string, { code: string; message: string }[]>>('check_screens').home.filter((p) => p.code === 'noStep')
  assert.deepEqual(missing().length, 1)
  assert.match(missing()[0].message, /data-map-item="a"/)
  const moved = at<Saved>('update_interaction', { id: first.id, element: 'view', item: 'a' }).interaction
  assert.deepEqual([moved.element, moved.item], [a, 'a'])
  assert.match(add({ element: 'view', item: 'zz' }).warnings.join(), /data-map-item="zz"/)
})

test('keeps the context short, follows a rename and names the item of a step', () => {
  agent('create_project', { path: 'short' })
  const at = <T = unknown>(action: string, args: object = {}) => agent<T>(action, { project: 'short', ...args })
  const long = 'x'.repeat(3000)
  for (const prompt of ['one', 'two', long, 'four']) at('list_files', { prompt })
  at('create_screen', { prompt: 'four', name: 'list' })
  at('update_file', {
    prompt: 'four',
    file: 'features/list/list.html',
    content: page('<ul><li data-map-item="r1"><h2>Friday</h2><button data-map-key="drop">Drop</button></li></ul>'),
  })
  at('add_interaction', { prompt: 'four', from: 'list', element: 'drop', item: 'r1', type: 'update' })
  const context = at<{ earlier: string[]; prompts: { prompt: string; files?: string[] }[] }>('get_context', {
    prompt: 'five',
  })
  assert.deepEqual([context.prompts.length, context.earlier.length > 0], [3, true])
  assert.ok(context.prompts.every((p) => p.prompt.length < 900))
  assert.equal(context.prompts.filter((p) => p.files).length, 1)

  runAction('open_project', { path: 'short' }, 'app')
  assert.equal(getState().map.interactions[0].itemText, 'Friday')
  at('update_file', {
    file: 'spec/list.html',
    content: '<title>List</title><a href="../features/list/list.html">L</a>',
  })
  const result = at<{ files: string[]; warnings: string[] }>('rename_screen', { name: 'list', to: 'bookings' })
  assert.ok(result.files.includes('features/bookings/bookings.html') && result.files.includes('spec/list.html'))
  assert.match(result.warnings.join(), /spec\/list\.html is still under the old name "list"/)
  const call = getState().prompts.at(-1)!.calls.at(-1)!
  assert.deepEqual([call.target, call.to], ['list', 'bookings'])
  runAction('open_project', { path: 'shop' }, 'app')
})

test('never writes a whole file over what someone else changed', () => {
  agent('create_project', { path: 'two' })
  const by = <T = unknown>(prompt: string, action: string, args: object = {}) =>
    agent<T>(action, { project: 'two', prompt, ...args })
  const file = 'spec/notes.html'
  const note = (body: string) => `<!doctype html><title>Notes</title><body>${body}</body>`
  by('A', 'update_file', { file, content: note('<p>one</p>') })
  by('B', 'read_file', { file })
  by('A', 'update_file', { file, content: note('<p>one</p><p>two</p>') })
  assert.throws(() => by('B', 'update_file', { file, content: note('<p>mine</p>') }), { code: 'changedSince' })
  // An edit of what still matches goes through, and does not bring the copy up to date.
  by('B', 'edit_file', { file, edits: [{ old: 'one', new: 'uno' }] })
  assert.throws(() => by('B', 'update_file', { file, content: note('') }), { code: 'changedSince' })
  by('B', 'read_file', { file })
  by('B', 'update_file', { file, content: note('<p>both</p>') })
  // Its own writes, with what the server adds to them, are not news to it.
  by('B', 'update_file', { file, content: note('<p>again</p>') })
  const home = 'features/home/home.html'
  by('B', 'read_file', { file: home })
  by('B', 'insert_component', { name: 'modal', screen: 'home' })
  by('B', 'update_file', { file: home, content: page('<p>new</p>') })

  runAction('open_project', { path: 'two' }, 'app')
  const records = getState().prompts
  assert.deepEqual(
    records.map((r) => r.prompt).filter((p) => p === 'A' || p === 'B'),
    ['A', 'B'],
  )
  by('A', 'list_files')
  assert.deepEqual([getState().prompts.length, getState().prompts.at(-1)!.prompt], [records.length, 'A'])
  runAction('open_project', { path: 'shop' }, 'app')
})

test('keeps what agents and the app are sent small in a large project', () => {
  agent('create_project', { path: 'large' })
  const at = <T = unknown>(action: string, args: object = {}) => agent<T>(action, { project: 'large', ...args })
  for (let i = 0; i < 14; i++) {
    at('update_file', { prompt: `p${i}`, file: `spec/topics/t${i}.html`, content: '<title>T</title><p>t</p>' })
  }
  const context = at<{ spec: { file: string }[]; otherSpecPages: Record<string, number> }>('get_context')
  assert.ok(context.spec.length <= 12 && context.otherSpecPages['spec/topics/'] > 0)
  at('create_screen', { name: 'extra' })
  const one = at<SiteMap>('get_map', { screen: 'extra' })
  assert.deepEqual(
    one.screens.map((s) => s.id),
    ['extra'],
  )
  runAction('open_project', { path: 'large' }, 'app')
  const records = getState().prompts
  assert.deepEqual([records[0].calls.length, records.at(-1)!.calls.length > 0], [0, true])
  runAction('open_project', { path: 'shop' }, 'app')
})

test('names screens by title, in the order their links are met', () => {
  agent('create_project', { path: 'titles' })
  const at = <T = unknown>(action: string, args: object = {}) => agent<T>(action, { project: 'titles', ...args })
  const titled = (title: string) => page('<a href="x.html" data-map-key="go">Go</a>').replace('>t<', `>${title}<`)
  for (const name of ['aaa', 'pickup']) {
    at('create_screen', { name })
    at('update_file', { file: `features/${name}/${name}.html`, content: titled(name === 'aaa' ? 'Last' : '領藥進度') })
  }
  at('add_interaction', { from: 'home', element: 'home', type: 'update' })
  at('update_file', { file: 'features/home/home.html', content: titled('Home') })
  at('add_interaction', { from: 'home', element: 'go', type: 'navigate', to: 'pickup' })
  const context = at<{ screens: string[] }>('get_context')
  assert.equal(context.screens.join(), 'home "Home", pickup "領藥進度", aaa "Last"')
  const scoped = at<{ interactions: Interaction[]; incoming: Interaction[] }>('get_map', { screen: 'pickup' })
  assert.deepEqual(
    [scoped.interactions.length, scoped.incoming[0].from, scoped.incoming[0].toTitle],
    [0, 'home', '領藥進度'],
  )
  runAction('open_project', { path: 'titles' }, 'app')
  assert.ok(getState().changed['features/pickup/pickup.html'])
  at('rename_screen', { name: 'aaa', to: 'bbb' })
  assert.deepEqual([getState().renames[0].from, getState().renames[0].to], ['aaa', 'bbb'])
  runAction('open_project', { path: 'shop' }, 'app')
})

test('tells which page of the specification is about a screen, and which screens are to be made', () => {
  agent('create_project', { path: 'mapped' })
  const at = (file: string, ...to: string[]) =>
    agent('update_file', {
      project: 'mapped',
      file,
      content: `<title>T</title>${to.map((name) => `<a href="../features/${name}/${name}.html">${name === 'later' ? 'Coming' : name}</a>`).join('')}`,
    })
  at('spec/index.html', 'home', 'later')
  at('spec/all.html', 'home', 'later')
  at('spec/home.html', 'home')
  runAction('open_project', { path: 'mapped' }, 'app')
  const { specOf, planned } = getState()
  assert.deepEqual(
    [specOf, planned],
    [{ home: 'spec/home.html', later: 'spec/all.html' }, [{ id: 'later', title: 'Coming' }]],
  )
  runAction('open_project', { path: 'shop' }, 'app')
})

test('lists the steps in a line each, and in full when asked', () => {
  const short = agent<{ interactions: string[] }>('get_map')
  assert.match(short.interactions[0], /^i1 \S+ /)
  assert.equal(typeof agent<SiteMap>('get_map', { detail: true }).interactions[0], 'object')
  assert.equal(typeof (runAction('get_map', {}, 'app') as SiteMap).interactions[0], 'object')
})

test('puts a copy where it is asked for', () => {
  agent('create_project', { path: 'placed' })
  const at = <T = unknown>(action: string, args: object = {}) => agent<T>(action, { project: 'placed', ...args })
  at('create_component', { name: 'chip', html: '<p class="chip"><img data-map-prop="photo" src="a.png" alt=""></p>' })
  const home = 'features/home/home.html'
  at('update_file', {
    file: home,
    content: page('<main><section data-map-key="list"><h1>L</h1></section><div class="end">E</div></main>'),
  })
  const put = (args: object) => at('insert_component', { name: 'chip', screen: 'home', ...args })
  const item = (name: string) => ({ attributes: { 'data-map-item': name } })
  const html = () => fs.readFileSync(path.join(data, 'placed', home), 'utf8')
  put({ into: 'list', words: { photo: 'b.png' }, ...item('b') })
  put({ into: 'main > section', position: 'start', ...item('a') })
  put({ into: '.end', position: 'before', ...item('c') })
  put({ into: '.end', position: 'after', ...item('d') })
  const order = [...html().matchAll(/data-map-item="(\w)"|<h1|class="end"/g)].map((m) => m[1] ?? m[0])
  assert.equal(order.join(' '), 'a <h1 b c class="end" d')
  assert.match(html(), /src="b\.png"/)
  assert.throws(() => put({ into: 'nowhere' }), { code: 'elementNotOnScreen' })
  assert.throws(() => put({ into: 'p' }), { code: 'invalidInput' })
  assert.throws(() => put({ position: 'after' }), { code: 'invalidInput' })
  assert.throws(() => put({ attributes: { style: 'x' } }), { code: 'invalidInput' })
  at('update_file', { file: home, content: page('<main><section id="s" hidden><h2>Requests</h2></section></main>') })
  runAction('open_project', { path: 'placed' }, 'app')
  assert.equal(getState().uncovered.home, undefined)
  runAction('open_project', { path: 'shop' }, 'app')
})

test('tells a client of an earlier list of tools once, and takes JSON written as text', () => {
  assert.equal(outdated(newSession(), 'tools/call'), false)
  assert.equal(outdated(undefined, 'tools/call'), false)
  assert.deepEqual([outdated('old.1', 'tools/call'), outdated('old.1', 'tools/call')], [true, false])
  assert.deepEqual([outdated('old.2', 'tools/list'), outdated('old.2', 'tools/call')], [false, false])
  agent('create_project', { path: 'texts' })
  const made = agent<{ elements: unknown[] }>('insert_component', {
    project: 'texts',
    name: 'button',
    screen: 'home',
    attributes: '{"data-map-item":"z"}',
    words: '{"text":"Go"}',
  })
  assert.ok(made.elements.length)
  assert.throws(() => agent('insert_component', { project: 'texts', name: 'button', screen: 'home', words: '{' }), {
    code: 'invalidInput',
  })
})

test('reads only the elements asked for, as they are written', () => {
  const file = 'features/users/users.html'
  const all = read(file)
  const one = agent<string>('read_file', { file, element: 'add' })
  assert.ok(all.includes(one) && one.startsWith('<button'))
  const two = agent<string>('read_file', { file, element: '["add","about"]' }).split('\n\n')
  assert.ok(two.length === 2 && two.every((part) => all.includes(part)))
  assert.throws(() => agent('read_file', { file, element: 'nothing' }), { code: 'invalidInput' })
  agent('edit_file', { file, edits: [{ old: one, new: one.replace('>Add<', '>New<') }] })
  assert.match(read(file), />New</)
})

test('keeps the states of a screen, through renaming it', () => {
  agent('create_project', { path: 'stated' })
  const at = <T = unknown>(action: string, args: object = {}) => agent<T>(action, { project: 'stated', ...args })
  at('create_screen', { name: 'chat' })
  const states = [{ name: 'Empty', click: ['gone'] }]
  const made = at<{ states: string[]; warnings: string[] }>('set_states', { screen: 'chat', states })
  assert.deepEqual([made.states, made.warnings.length], [['Empty'], 1])
  assert.throws(() => at('set_states', { screen: 'chat', states: [states[0], states[0]] }), { code: 'invalidInput' })
  at('add_interaction', { from: 'home', element: 'home', type: 'update' })
  at('rename_screen', { name: 'chat', to: 'talk' })
  assert.deepEqual(at<SiteMap>('get_map').states, { talk: states })
  at('set_states', { screen: 'talk', states: [] })
  assert.equal(at<SiteMap>('get_map').states, undefined)
})

test('keeps the size of what was returned, and what a call changed on the screens', () => {
  agent('create_project', { path: 'sized' })
  const at = <T = unknown>(action: string, args: object = {}) => agent<T>(action, { project: 'sized', ...args })
  const file = 'features/home/home.html'
  const source = at<string>('read_file', { file })
  const made = at<{ elements: { elementId: string }[] }>('insert_component', { name: 'button', screen: 'home' })
  at('set_states', { screen: 'home', states: [{ name: 'Typed', click: [{ fill: 'none', value: 'hi' }] }] })
  at('get_map', { screen: 'home' })
  runAction('open_project', { path: 'sized' }, 'app')
  const calls = runAction('get_activity', {}, 'app') as ActivityCall[]
  const of = (tool: string) => calls.find((c) => c.tool === tool)!
  assert.equal(of('read_file').size, source.length)
  assert.deepEqual([of('read_file').narrowed, of('get_map').narrowed], [undefined, true])
  assert.ok((of('insert_component') as ToolCall).elements!.includes(made.elements[0].elementId))
  assert.deepEqual((of('set_states') as ToolCall).states, ['Typed'])
  runAction('open_project', { path: 'shop' }, 'app')
})

test('keeps how the screens were before the last message that changed them', () => {
  agent('create_project', { path: 'shown' })
  const by = (prompt: string) => (action: string, args: object) => agent(action, { project: 'shown', prompt, ...args })
  const file = 'features/home/home.css'
  by('第一次')('update_file', { file, content: 'main { color: red; }\n' })
  const second = by('第二次')
  second('update_file', { file, content: 'main { color: blue; }\n' })
  second('update_file', { file, content: 'main { color: green; }\n' })
  second('set_states', { screen: 'home', states: [{ name: 'Empty' }] })
  // What changes nothing a screen shows with leaves it, as report_done does.
  by('第三次')('report_done', { summary: 'ok' })
  const state = viewing('shown', getState)
  assert.deepEqual(state.lastChange?.states, { home: ['Empty'] })
  assert.equal(state.lastChange?.files[file], true)
  const served = (asked: string) => servePreview(asked).body.toString()
  assert.match(served(`~p/shown/~before/${file}`), /red/)
  assert.match(served(`~p/shown/${file}`), /green/)
  const kept = Object.keys(unzipSync(exportProject(path.join(data, 'shown'))))
  assert.ok(!kept.some((name) => name.startsWith('.map/before/')))
  by('第四次')('update_file', { file: 'features/home/home.js', content: '// new\n' })
  assert.deepEqual(viewing('shown', getState).lastChange?.states, {})
  assert.match(served(`~p/shown/~before/${file}`), /green/)
})

const asked = (params: { name: string; arguments: object }) => ({
  ...params,
  arguments: { prompt: '量版面', replyingTo: '', ...params.arguments },
})

test('tells with check_screens when there is no browser to measure the layout', async () => {
  const params = { name: 'check_screens', arguments: { project: 'shop', layout: 'true' } }
  const message = { id: 9, method: 'tools/call', params }
  const reply = await withLayout(message, handleMcp({ ...message, params: asked(params) })!)
  const { content } = (reply as { result: { content: { text: string }[] } }).result
  assert.match(content[1].text, /no browser/)
})

test('joins states to those of a screen, and drops them by name', () => {
  agent('create_project', { path: 'joined' })
  const at = (args: object) =>
    agent<{ states: string[]; removed?: string[] }>('set_states', { project: 'joined', screen: 'home', ...args })
  assert.equal(at({ states: [{ name: 'a' }, { name: 'b' }] }).removed, undefined)
  assert.deepEqual(at({ mode: 'merge', states: [{ name: 'c' }, { name: 'a', hide: ['x'] }] }).states, ['a', 'b', 'c'])
  assert.deepEqual(at({ remove: ['b'] }).removed, ['b'])
  const replaced = at({ states: [{ name: 'd' }] })
  assert.deepEqual([replaced.states, replaced.removed], [['d'], ['a', 'c']])
  assert.throws(() => at({}), { code: 'invalidInput' })
})

test('keeps a call as the agent got it, and a layout that was not measured as a failure', async () => {
  const params = { name: 'check_screens', arguments: { project: 'joined', layout: true } }
  const message = { id: 10, method: 'tools/call', params: asked(params) }
  const answer = await withLayout(message, handleMcp(message)!)
  const { content } = (answer as { result: { content: { text: string }[] } }).result
  runAction('open_project', { path: 'joined' }, 'app')
  const call = (runAction('get_activity', {}, 'app') as ActivityCall[]).findLast((c) => c.tool === 'check_screens')!
  assert.deepEqual([call.size, call.layout], [content.reduce((sum, c) => sum + c.text.length, 0), true])
  assert.equal(typeof call.ms, 'number')
  const failures = runAction('get_failures', {}, 'app') as ActivityFailure[]
  assert.match(failures.at(-1)!.error, /Layout not measured: .*no browser/)
  runAction('open_project', { path: 'shop' }, 'app')
})

test('reads pages without the IDs, several at once, and edits them keeping the IDs', () => {
  const at = <T = Record<string, unknown>>(name: string, args: object = {}) =>
    runAction(name, { prompt: 'plain', replyingTo: '', project: 'plain', ...args }, 'mcp') as T
  at('create_project', { path: 'plain' })
  const home = 'features/home/home.html'
  const whole = page('<main><h1>Title</h1><p>Words</p></main>')
  at('update_file', { file: home, content: whole })
  const before = at<string>('read_file', { file: home })
  const idOf = (html: string, tag: string) => new RegExp(`<${tag}[^>]* data-map-id="([^"]+)"`).exec(html)![1]
  const both = at<string>('read_file', { files: [home, 'README.md'], plain: true })
  assert.match(both, /^=== features\/home\/home\.html ===\n/)
  assert.match(both, /=== README\.md ===\n/)
  assert.doesNotMatch(both, /data-map-id="/)
  assert.equal(at<string>('read_file', { file: home, element: idOf(before, 'p'), plain: true }), '<p>Words</p>')
  const changed = at<{ removed?: string[] }>('edit_file', {
    file: home,
    edits: [{ old: '<h1>Title</h1>', new: '<h1 class="big">Heading</h1>' }],
  })
  assert.equal(changed.removed, undefined)
  let after = at<string>('read_file', { file: home })
  assert.equal(idOf(after, 'h1'), idOf(before, 'h1'))
  const dropped = at<{ removed: string[] }>('edit_file', { file: home, edits: [{ old: '<p>Words</p>', new: '' }] })
  assert.equal(dropped.removed.length, 1)
  assert.match(dropped.removed[0], /^p \(el-.*"Words"$/)
  after = at<string>('read_file', { file: home })
  assert.equal(idOf(after, 'h1'), idOf(before, 'h1'))
  assert.throws(() => at('read_file', {}), { code: 'invalidInput' })
  assert.throws(() => at('read_file', { files: [home], element: 'x' }), { code: 'invalidInput' })
  at('set_states', { screen: 'home', states: [{ name: 'mine', hash: '#mine', storage: { story: { a: 1 } } }] })
  assert.deepEqual(at<{ states: Record<string, object[]> }>('get_map', { screen: 'home' }).states.home, [
    { name: 'mine', hash: '#mine', storage: { story: { a: 1 } } },
  ])
  assert.throws(
    () => at('set_states', { screen: 'home', states: [{ name: 'big', storage: { a: 'x'.repeat(5000) } }] }),
    { code: 'invalidInput' },
  )
  runAction('open_project', { path: 'shop' }, 'app')
})

test('tells the parts of one message apart and keeps the calls of each', () => {
  agent('create_project', { path: 'piecewise' })
  const by = (action: string, args: object = {}) =>
    runAction(action, { project: 'piecewise', prompt: '做兩個功能', replyingTo: '', ...args }, 'mcp')
  by('list_files')
  by('report_done', { summary: '第一個', more: true })
  for (let i = 0; i < 305; i++) by('list_files')
  by('report_done', { summary: '第二個' })
  const records = listPrompts(path.join(data, 'piecewise')).filter((r) => r.prompt === '做兩個功能')
  assert.equal(records.length, 1)
  assert.deepEqual(
    partsOf(records[0].calls).map((p) => [p.summary, p.calls.length]),
    [
      ['第一個', 2],
      ['第二個', 300],
    ],
  )
  assert.equal(records[0].calls.filter(finished).length, 1)
})

test('asks the agent to keep a copy of the project when it reports', () => {
  agent('create_project', { path: 'copy-asked' })
  const said = runAction(
    'report_done',
    { project: 'copy-asked', prompt: '存檔', replyingTo: '', summary: '好了' },
    'mcp',
  )
  assert.match(String(said), /\/api\/export\?project=copy-asked/)
})
