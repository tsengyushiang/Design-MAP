import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { findingText } from '../shared/layout.ts'
import { keepResults, layoutProblems } from '../server/services/layoutResults.ts'

test('says a finding in words, with what makes a box that wide', () => {
  const finding = { code: 'typedScrolls' as const, params: { box: '', px: 27 }, from: 'title' }
  assert.equal(findingText(finding), 'with long text typed: the page scrolls sideways by 27px, from title')
})

test('tells the app only of screens that are still as they were measured', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'layout-'))
  const problem = { code: 'buttonsNoSpace' as const, params: { a: 'ok', b: 'no' }, states: [''] }
  const of = { home: '1', feed: '1' }
  keepResults(root, {
    screens: { home: { of: '1', problems: [problem] }, feed: { of: '1', problems: [] } },
    between: {
      of: createHash('sha1').update(JSON.stringify(of)).digest('hex'),
      screens: { feed: [problem] },
    },
  })
  assert.deepEqual(layoutProblems(root, of), { home: [problem], feed: [problem] })
  // A change of one takes what was said of it, and what was said from comparing it with others.
  assert.deepEqual(layoutProblems(root, { home: '2', feed: '1' }), {})
  assert.deepEqual(layoutProblems(root, { home: '1', feed: '2' }), { home: [problem] })
  fs.rmSync(root, { recursive: true })
})
