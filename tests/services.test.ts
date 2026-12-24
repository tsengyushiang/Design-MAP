import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { unzipSync } from 'fflate'
import {
  addComment,
  deleteComment,
  getPrompt,
  listComments,
  updateComment,
  withHandled,
} from '../server/services/comments.ts'
import { resolveInside } from '../server/lib/files.ts'
import { commit, compare, listVersions, restore, versionSummaries, zipFolder } from '../server/services/history.ts'
import * as map from '../server/services/map.ts'
import * as base from '../server/services/project.ts'
import { defaultBase, defaultTokens } from '../server/services/templates.ts'
import { diffLines } from '../server/lib/diff.ts'
import { listRounds } from '../server/services/rounds.ts'
import * as screens from '../server/services/screens.ts'
import { insert, mentioned, remove } from '../src/features/screens/placeholders.ts'
import { parseTerms, readTerminology, saveTerminology } from '../server/services/terminology.ts'
import * as tokens from '../server/services/tokens.ts'

const project = { ...base, ...screens, ...map, ...tokens }

/** A design system with no comments of its own. */
const none = fs.mkdtempSync(path.join(os.tmpdir(), 'map-none-'))

/** A comment that is already submitted, as most tests here need it. */
function submit(root: string, input: Parameters<typeof addComment>[1]) {
  updateComment(root, addComment(root, input).id, { status: 'open' })
}

function newProject() {
  const root = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'map-')), 'demo')
  project.createProject(root)
  // Projects get these from the design system.
  fs.mkdirSync(path.join(root, 'styles'), { recursive: true })
  fs.writeFileSync(path.join(root, 'styles/tokens.css'), defaultTokens)
  fs.writeFileSync(path.join(root, 'styles/base.css'), defaultBase)
  project.ensureIds(root)
  return root
}

const home = (root: string) => fs.readFileSync(path.join(root, 'features/home/home.html'), 'utf8')
const write = (root: string, source: string) => fs.writeFileSync(path.join(root, 'features/home/home.html'), source)
const idOf = (root: string, tag: string) => new RegExp(`<${tag}\\b[^>]*data-map-id="([^"]+)"`).exec(home(root))![1]

test('keeps named projects inside the data folder', () => {
  assert.equal(project.projectRoot('/data', 'demo'), path.join('/data', 'demo'))
  for (const name of ['', '..', '../x', 'a/b', 'a\\b', '.map']) {
    assert.throws(() => project.projectRoot('/data', name), name)
  }
})

test('adds stable, unique element IDs', () => {
  const root = newProject()
  const first = home(root)
  project.ensureIds(root)
  assert.equal(home(root), first)
  project.duplicateScreen(root, 'home', 'copy')
  project.ensureIds(root)
  const all = [
    ...`${home(root)}${fs.readFileSync(path.join(root, 'features/copy/copy.html'), 'utf8')}`.matchAll(
      /data-map-id="([^"]+)"/g,
    ),
  ]
  assert.equal(new Set(all.map((m) => m[1])).size, all.length)
})

test('keeps tokens.yaml and tokens.css in step', () => {
  const root = newProject()
  const css = () => fs.readFileSync(path.join(root, 'styles/tokens.css'), 'utf8')
  project.addToken(root, '--color-accent', '#ff00ff')
  project.writeToken(root, '--color-accent', '#00ff00')
  assert.match(css(), /--color-accent: #00ff00;/)
  project.saveYaml(root, project.readYaml(root).replace(/accent: .*/, 'accent: #123456'))
  assert.match(css(), /--color-accent: #123456;/)
  assert.throws(() => project.saveYaml(root, 'color:\n  text: red\n'), /still used/)
  assert.throws(() => project.saveYaml(root, 'color: [\n'), /YAML/)
  assert.throws(() => project.writeToken(root, '--color-text', 'red; } body { color: red'))
  project.addFont(root, 'My Font', 'x.woff2', Buffer.from('abc').toString('base64'))
  assert.match(css(), /@font-face/)
  assert.match(css(), /--font-family-my-font:/)
})

test('refuses paths outside the project and hidden files', () => {
  const root = newProject()
  assert.throws(() => resolveInside(root, '../secret.txt'))
  assert.throws(() => resolveInside(root, '.map/comments.json'))
})

test('reports problems with a code and its values', () => {
  const root = newProject()
  assert.throws(() => getPrompt(root, none), { code: 'noOpenRequests', message: 'There are no open requests' })
  assert.throws(() => saveTerminology(root, 'save: Save\n'), { code: 'termNeedsWord', params: { term: 'save' } })
})

test('tells the agent which element a request should look like', () => {
  const root = newProject()
  const elementId = idOf(root, 'button')
  submit(root, { screen: 'home', elementId, comment: 'Match it', reference: 'el-standard' })
  assert.match(getPrompt(root, none), /Match the element: data-map-id="el-standard"/)
})

test('flags requests an agent has worked on', () => {
  const root = newProject()
  commit(root, 'original')
  const elementId = idOf(root, 'button')
  const handled = () => withHandled(root, listComments(root), listVersions(root)).map((c) => !!c.handled)
  submit(root, { screen: 'home', elementId, comment: 'Rename it' })
  assert.deepEqual(handled(), [false])
  write(root, home(root).replace('>Primary button<', ' data-map-rev="r1">Save<'))
  commit(root, 'mcp')
  assert.deepEqual(handled(), [true])
  // A new request that reuses the ID is not taken for done.
  deleteComment(root, 'r1')
  submit(root, { screen: 'home', elementId, comment: 'Something else' })
  assert.deepEqual(handled(), [false])
})

test('sends a rejected change again until the agent redoes it', () => {
  const root = newProject()
  commit(root, 'original')
  const handled = () => !!withHandled(root, listComments(root), listVersions(root))[0].handled
  const agentWrites = (label: string) => {
    write(root, home(root).replace(/(<button[^>]*?)( data-map-rev="r1")?>[^<]*</, `$1 data-map-rev="r1">${label}<`))
    commit(root, 'mcp')
  }
  submit(root, { screen: 'home', elementId: idOf(root, 'button'), comment: 'Rename it' })
  agentWrites('Save')
  assert.equal(handled(), true)

  updateComment(root, 'r1', { status: 'resolved' })
  updateComment(root, 'r1', { status: 'open' })
  assert.equal(handled(), false)
  assert.match(getPrompt(root, none), /Request r1/)
  agentWrites('Keep')
  assert.equal(handled(), true)

  updateComment(root, 'r1', { comment: 'Call it Store' })
  assert.equal(handled(), false)
  assert.equal(listComments(root)[0].status, 'open')
})

test('records versions, compares and restores them', () => {
  const root = newProject()
  commit(root, 'original')
  assert.equal(commit(root, 'app'), null)
  const id = idOf(root, 'button')
  submit(root, { screen: 'home', elementId: id, comment: 'Rename it' })
  assert.match(getPrompt(root, none), /Request r1/)
  assert.equal(listComments(root)[0].status, 'sent')
  write(root, home(root).replace('>Primary button<', ' data-map-rev="r1">Save<'))
  commit(root, 'mcp')
  assert.deepEqual(listVersions(root).at(-1)?.requests, ['r1'])
  assert.deepEqual(versionSummaries(root).at(-1)?.files, ['features/home/home.html'])
  // A version saved without the list of files gets it worked out.
  const meta = path.join(root, '.map/versions/2/meta.json')
  const legacy = { ...JSON.parse(fs.readFileSync(meta, 'utf8')), files: undefined }
  fs.writeFileSync(meta, JSON.stringify(legacy))
  assert.deepEqual(versionSummaries(root).at(-1)?.files, ['features/home/home.html'])
  assert.deepEqual(
    compare(root, 2).changed.map((c) => c.id),
    [id],
  )
  restore(root, 1)
  assert.match(home(root), /Primary button/)
})

test('zips without hidden folders and can strip MAP attributes', () => {
  const root = newProject()
  commit(root, 'original')
  fs.writeFileSync(path.join(root, 'map.json'), '{}')
  const files = unzipSync(zipFolder(root, { clean: true }))
  // The usage guide is not part of what is delivered.
  assert.ok(!files['map.json'] && files['index.html'])
  assert.ok(!Object.keys(files).some((f) => f.startsWith('.map')))
  assert.ok(!Buffer.from(files['features/home/home.html']).toString().includes('data-map-id'))
})

test('reads the terminology and refuses a broken one', () => {
  const root = newProject()
  assert.equal(parseTerms(readTerminology(root))[0].words.en, 'Save')
  assert.throws(() => saveTerminology(root, 'save: Save\n'), /language/)
  saveTerminology(root, 'add:\n  en: Add\n  avoid: [Create]\n')
  assert.deepEqual(parseTerms(readTerminology(root))[0].avoid, ['Create'])
})

test('shows the changed lines with a little context', () => {
  const before = ['a', 'b', 'c', 'd', 'e'].join('\n')
  const after = ['a', 'b', 'c', 'D', 'e'].join('\n')
  assert.deepEqual(
    diffLines(before, after, 1).map((l) => [l.type, l.text]),
    [
      ['gap', ''],
      ['same', 'c'],
      ['removed', 'd'],
      ['added', 'D'],
      ['same', 'e'],
    ],
  )
  assert.deepEqual(diffLines(before, before), [])
})

test('starts a version when new requests are sent, not when they are copied again', () => {
  const root = newProject()
  commit(root, 'original')
  submit(root, { screen: 'home', comment: 'Add a page' })
  getPrompt(root, none)
  getPrompt(root, none, ['r1'])
  const rounds = listRounds(root)
  assert.equal(rounds.length, 2)
  assert.deepEqual(rounds[1].requests, [{ id: 'r1', screen: 'home', text: 'Add a page' }])
  assert.match(getPrompt(root, none, ['r1']), /About: the whole screen/)
})

test('tells the agent which elements the places in a request are', () => {
  const root = newProject()
  const refs = [{ id: idOf(root, 'button'), screen: 'home', label: '1 Primary' }]
  submit(root, { screen: 'home', comment: 'Move [1 Primary] up', refs })
  const prompt = getPrompt(root, none)
  assert.match(prompt, /^Project: .+ \(pass it as "project"/)
  assert.match(prompt, /\[1 Primary\] is data-map-id="el-[0-9a-f]+" in features\/home\/home\.html/)
})

test('fills places one by one and keeps their names apart', () => {
  const first = insert({ text: 'A  B', refs: [] }, 2, { id: 'a' }, 'home', 'Save')
  assert.equal(first.writing.text, 'A [1 Save] B')
  assert.equal(first.caret, 10)
  const second = insert(first.writing, Infinity, { id: 'b' }, 'home', '[Save]')
  assert.equal(second.writing.text, 'A [1 Save] B[2 Save]')
  // The same element keeps its number.
  assert.equal(insert(second.writing, 0, { id: 'a' }, 'home', 'Save').writing.text, '[1 Save]A [1 Save] B[2 Save]')
  assert.deepEqual(remove(second.writing, second.writing.refs[0]), {
    text: 'A  B[2 Save]',
    refs: [second.writing.refs[1]],
  })
  assert.equal(mentioned({ text: 'gone', refs: second.writing.refs }).length, 0)
})
