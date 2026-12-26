import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { unzipSync } from 'fflate'
import { addComment, getPrompt, listComments, updateComment, withImplemented } from '../server/services/comments.ts'
import { resolveInside } from '../server/lib/files.ts'
import { madeForDownload, zipFolder } from '../server/services/delivery.ts'
import { demoAsOnScreens } from '../server/preview/demo.ts'
import { withCurrentRules } from '../server/services/readme.ts'
import { parsePage, readIndex, stampVersions, writeComponent } from '../server/services/components.ts'
import { normalizeSystem } from '../server/services/system.ts'
import * as map from '../server/services/map.ts'
import * as base from '../server/services/project.ts'
import { agentReadme, defaultBase, defaultTokens } from '../server/services/templates.ts'
import * as screens from '../server/services/screens.ts'
import { insert, mentioned, remove } from '../src/features/screens/placeholders.ts'
import { parseTerms, readTerminology, saveTerminology } from '../server/services/terminology.ts'
import * as tokens from '../server/services/tokens.ts'

const project = { ...base, ...screens, ...map, ...tokens }

/** A design system with no comments of its own. */
const none = fs.mkdtempSync(path.join(os.tmpdir(), 'map-none-'))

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
  fs.cpSync(path.join(root, 'features/home'), path.join(root, 'features/copy'), { recursive: true })
  fs.renameSync(path.join(root, 'features/copy/home.html'), path.join(root, 'features/copy/copy.html'))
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
  addComment(root, { screen: 'home', elementId, comment: 'Match it', reference: 'el-standard' })
  assert.match(getPrompt(root, none), /Match the element: data-map-id="el-standard"/)
})

test('counts a request as done once taken, until it is reopened', () => {
  const root = newProject()
  addComment(root, { screen: 'home', elementId: idOf(root, 'button'), comment: 'Rename it' })
  getPrompt(root, none)
  assert.equal(listComments(root)[0].status, 'resolved')
  assert.ok(listComments(root)[0].resolvedAt)
  updateComment(root, 'r1', { status: 'open' })
  assert.equal(listComments(root)[0].resolvedAt, undefined)
  assert.match(getPrompt(root, none), /Request r1/)
})

test('counts a comment as carried out once its element is changed and marked', () => {
  const root = newProject()
  addComment(root, { screen: 'home', elementId: idOf(root, 'button'), comment: 'Rename it' })
  const done = () => !!withImplemented(root, listComments(root))[0].implemented
  assert.equal(done(), false)
  write(root, home(root).replace('>Primary button<', ' data-map-rev="r1">Save<'))
  assert.equal(done(), true)
  // Asked again, only what changes from now on counts.
  updateComment(root, 'r1', { status: 'open' })
  assert.equal(done(), false)
  write(root, home(root).replace('>Save<', '>Store<'))
  assert.equal(done(), true)
})

test('zips for developers without hidden folders', () => {
  const root = newProject()
  fs.writeFileSync(path.join(root, 'map.json'), '{}')
  const files = unzipSync(zipFolder(root))
  const text = (file: string) => Buffer.from(files[file]).toString()
  // The steps are written out for developers, who also get a README of their own.
  assert.ok(files['map.json'] && text('index.html').includes('href="steps.html"'))
  assert.ok(madeForDownload('steps.html', text('steps.html')) && madeForDownload('README.md', text('README.md')))
  assert.ok(!text('README.md').includes('Rules for agents'))
  // The exported map still reads as one.
  assert.deepEqual(map.parseMap(text('map.json')).problems, [])
  assert.ok(fs.readFileSync(path.join(root, 'README.md'), 'utf8').startsWith('# Rules for agents'))
  assert.ok(!Object.keys(files).some((f) => f.startsWith('.map')))
})

test('reads the terminology and refuses a broken one', () => {
  const root = newProject()
  assert.equal(parseTerms(readTerminology(root))[0].words.en, 'Save')
  assert.throws(() => saveTerminology(root, 'save: Save\n'), /language/)
  saveTerminology(root, 'add:\n  en: Add\n  avoid: [Create]\n')
  assert.deepEqual(parseTerms(readTerminology(root))[0].avoid, ['Create'])
})

test('copies a request again after it was taken', () => {
  const root = newProject()
  addComment(root, { screen: 'home', comment: 'Add a page' })
  getPrompt(root, none)
  assert.match(getPrompt(root, none, ['r1']), /About: the whole screen/)
})

test('tells the agent which elements the places in a request are', () => {
  const root = newProject()
  const refs = [{ id: idOf(root, 'button'), screen: 'home', label: '1 Primary' }]
  addComment(root, { screen: 'home', comment: 'Move [1 Primary] up', refs })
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

test('makes a whole page of a demo written as its sections alone', () => {
  const root = newProject()
  writeComponent(
    root,
    'icons',
    { html: '<i data-icon="home"></i>', js: "document.querySelectorAll('[data-icon]')" },
    true,
  )
  const sections = '<section data-variant="default"><article class="post"><i data-icon="more"></i></article></section>'
  writeComponent(root, 'post', { html: sections, css: '.post { margin: 0; }' }, true)
  const demo = () => fs.readFileSync(path.join(root, 'project-components/post/post.html'), 'utf8')
  const version = () => readIndex(root).post.version
  stampVersions(root)
  const before = version()
  normalizeSystem(root)
  assert.match(demo(), /^<!doctype html>/)
  for (const file of ['../../styles/tokens.css', 'href="post.css"', '../../project-components/icons/icons.js'])
    assert.ok(demo().includes(file))
  assert.equal(parsePage(demo(), 'post').variants.length, 1)
  // Its copies are as they were.
  assert.equal(version(), before)
  const whole = demo()
  normalizeSystem(root)
  assert.equal(demo(), whole)
})

test('serves a demo page as the screens show it', () => {
  const root = newProject()
  writeComponent(root, 'theme', { html: '<i class="page"></i>', css: '.page { max-width: 470px; }' }, true)
  writeComponent(root, 'post', { html: '<article class="post"></article>', css: '.post { margin: 0; }' }, true)
  fs.writeFileSync(
    path.join(root, 'features/home/home.html'),
    '<html><head><link href="../../project-components/theme/theme.css"></head><body><main class="page"></main></body></html>',
  )
  const source = fs.readFileSync(path.join(root, 'project-components/post/post.html'), 'utf8')
  const served = demoAsOnScreens(source, root, 'project-components/post', 'post')
  assert.ok(served.includes('theme/theme.css') && served.includes('max-width: 470px'))
})

test('keeps the rules in a README current and what the project added', () => {
  // Already as it should be.
  assert.equal(withCurrentRules(agentReadme), agentReadme)
  const stale = agentReadme.replace('Structure', 'Old rules') + '\nOurs: dates are written in full.\n'
  assert.equal(withCurrentRules(stale), `${agentReadme}\nOurs: dates are written in full.\n`)
  // Rules of an earlier release that were changed by hand are kept below the current ones.
  const changed = withCurrentRules('# Rules for agents\n\nStructure\n- our own rule\n')!
  assert.ok(changed.startsWith(agentReadme) && changed.includes('- our own rule'))
  assert.equal(withCurrentRules(changed), changed)
  assert.equal(withCurrentRules('# My coffee shop\n'), null)
})

test('has the words of every step in both languages', async () => {
  const { stepWords } = await import('../shared/steps.ts')
  const { en } = await import('../src/i18n/locales/en.ts')
  const { zhHant } = await import('../src/i18n/locales/zh-Hant.ts')
  for (const dictionary of [en, zhHant]) {
    const t = (key: string) => {
      const found = key.split('.').reduce<unknown>((at, part) => (at as Record<string, unknown>)?.[part], dictionary)
      assert.equal(typeof found, 'string', key)
      return found as string
    }
    const step = { id: 'a', from: 'a', to: 'b', element: 'x', order: 0, trigger: 'click', type: 'navigate' } as const
    for (const more of [{ elementText: '送出' }, { key: 'send' }, { elementTag: 'button', item: '1' }]) {
      stepWords({ ...step, ...more } as Parameters<typeof stepWords>[0], t)
    }
  }
})
