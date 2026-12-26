import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changedElements } from '../server/services/changes.ts'

const page = (body: string) => `<!doctype html><html><head></head><body data-map-id="body">${body}</body></html>`
const el = (id: string, inside = '') => `<div data-map-id="${id}">${inside}</div>`
const list = el('list', el('a', 'one') + el('b', 'two'))

test('names new elements and not what is inside them', () => {
  const now = page(list + el('card', el('words', el('deep', 'x'))))
  assert.deepEqual(changedElements(page(list), now), ['card'])
})

test('names what reads differently and what held a removed element', () => {
  assert.deepEqual(changedElements(page(list), page(list.replace('one', 'new'))), ['a'])
  assert.deepEqual(changedElements(page(list), page(el('list', el('a', 'one')))), ['list'])
  assert.deepEqual(changedElements(page(list), page(list)), [])
})
