import assert from 'node:assert/strict'
import { test } from 'node:test'
import { differing, type Item } from '../server/services/changes.ts'

const item = (key: string, parent: string, content = 'c', looks = 'l', place = '0'): Item => [
  key,
  parent,
  content,
  looks,
  place,
]
const page = [item('body', ''), item('list', 'body'), item('a', 'list'), item('b', 'list')]

test('names new elements and not what is inside them', () => {
  const now = [...page, item('card', 'body'), item('words', 'card')]
  assert.deepEqual(differing(page, now), ['card'])
})

test('names what looks or reads differently, and what takes on the looks of one around it with that one', () => {
  const restyled = [page[0], item('list', 'body', 'c', 'green'), item('a', 'list', 'c', 'green'), page[3]]
  assert.deepEqual(differing(page, restyled), ['list'])
  const reworded = [page[0], item('list', 'body', 'c', 'green'), item('a', 'list', 'new'), page[3]]
  assert.deepEqual(differing(page, reworded), ['list', 'a'])
})

test('names what held a removed element, and what moved when nothing else differs', () => {
  assert.deepEqual(differing(page, page.slice(0, 3)), ['list'])
  assert.deepEqual(differing(page, [...page.slice(0, 3), item('b', 'list', 'c', 'l', '9')]), ['b'])
  assert.deepEqual(differing(page, page), [])
})
