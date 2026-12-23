import assert from 'node:assert/strict'
import { test } from 'node:test'
import { columns, layout, NODE } from '../src/features/map/layout.ts'

const link = (id: string, from: string, to: string) => ({ id, from, to })

test('puts screens in columns by the clicks it takes to reach them', () => {
  const links = [link('i1', 'home', 'list'), link('i2', 'list', 'detail'), link('i3', 'home', 'help')]
  const found = columns(['detail', 'help', 'home', 'list', 'other'], links, 'home')
  assert.deepEqual(Object.fromEntries(found), { home: 0, list: 1, help: 1, detail: 2, other: 0 })
})

test('draws an arrow for every click and none from a screen to itself', () => {
  const links = [
    link('i1', 'a', 'b'),
    link('i2', 'a', 'b'),
    link('i3', 'b', 'a'),
    link('i4', 'a', 'c'),
    link('i5', 'b', 'd'),
    link('i6', 'd', 'a'),
    link('i7', 'a', 'a'),
    link('gone', 'a', 'deleted'),
  ]
  const { edges, nodes, width, height } = layout(['a', 'b', 'c', 'd'], links, 'a')
  assert.deepEqual(edges.map((e) => e.id).sort(), ['i1', 'i2', 'i3', 'i4', 'i5', 'i6'])
  assert.equal(new Set(edges.map((e) => `${e.label.x} ${e.label.y}`)).size, edges.length)
  assert.ok(edges.every((e) => e.label.x > 0 && e.label.x < width && e.label.y > 0 && e.label.y < height))
  // Level and upright pieces only.
  assert.ok(edges.every((e) => /^M[\d.]+ [\d.]+( [HV][\d.]+)+$/.test(e.path)))
  // Screens never overlap.
  for (const one of nodes) {
    const clash = nodes.filter(
      (other) => other !== one && Math.abs(other.x - one.x) < NODE.width && Math.abs(other.y - one.y) < NODE.height,
    )
    assert.deepEqual(clash, [])
  }
})

test('starts an arrow at the clicked element', () => {
  const boxes = new Map([['i1', { x: 10, y: 40, width: 30, height: 8 }]])
  const { edges, nodes } = layout(['a', 'b'], [link('i1', 'a', 'b')], 'a', boxes)
  const a = nodes.find((n) => n.id === 'a')!
  assert.deepEqual(edges[0].start, { x: a.x + 40, y: a.y + 44 })
})
