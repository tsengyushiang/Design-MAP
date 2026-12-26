import { fileTree, kindOf, toolTree } from '../src/features/stats/tree.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buckets, byMessage, ranked, uncalled, failed } from '../src/features/stats/buckets.ts'
import { pageNames } from '../src/features/screens/pageNames.ts'
import { unprefixed } from '../src/features/shell/address.ts'

const call = (day: number, hour: number, files: string[] = []) => ({
  time: new Date(2026, 11, day, hour).toISOString(),
  message: 'p1',
  prompt: '做首頁',
  tool: 'update_file',
  files,
})

test('reads the page of an address with or without its project', () => {
  assert.equal(unprefixed('#p/team-shop/screens/cart'), '#screens/cart')
  assert.equal(unprefixed('#screens'), '#screens')
})

test('names changed files by the pages they belong to', () => {
  const screens = [{ id: 'cart', file: 'features/cart/cart.html', title: '購物車' }]
  const spec = [{ file: 'spec/index.html', title: '總覽' }]
  const files = [
    'README.md',
    'features/basket/basket.js',
    'features/cart/cart.css',
    'features/gone/gone.html',
    'spec/index.html',
  ]
  assert.deepEqual(pageNames(files, screens, spec, [{ from: 'basket', to: 'cart', time: '1' }]), {
    screens: [{ name: '購物車' }, { name: 'gone', removed: true }],
    spec: [{ name: '總覽' }],
  })
})

test('calls are counted by day and by hour, a file once in each', () => {
  const calls = [call(22, 9, ['a', 'b']), call(22, 9, ['a']), call(24, 15, ['a'])]
  assert.deepEqual(
    buckets(calls, 'day').map(({ calls, files }) => [calls, files]),
    [
      [2, 2],
      [0, 0],
      [1, 1],
    ],
  )
  const hours = buckets(calls, 'hour')
  assert.equal(hours.length, 24)
  assert.deepEqual(hours[9], { at: 9, calls: 2, files: 2 })
  assert.deepEqual(buckets([], 'day'), [])
})

test('names are ranked by how often they occur', () => {
  assert.deepEqual(ranked(['b', 'c', 'a', 'c']), [
    { name: 'c', count: 2 },
    { name: 'a', count: 1 },
    { name: 'b', count: 1 },
  ])
})

test('ranks messages by the calls they made, with the files each changed', () => {
  const later = { ...call(24, 15), message: 'p2', prompt: '好', replyingTo: '要改嗎？' }
  const calls = [later, call(22, 9, ['a', 'b']), call(22, 10, ['a'])]
  assert.deepEqual(
    byMessage(calls).map((m) => [m.prompt, m.calls, m.files, m.replyingTo]),
    [
      ['做首頁', 2, 2, undefined],
      ['好', 1, 0, '要改嗎？'],
    ],
  )
})

test('tells tools nobody uses from tools only other projects use', () => {
  const others = { a: { up: 2, read: 1 }, b: { up: 5 } }
  assert.deepEqual(uncalled(['up', 'read', 'gone'], ['read'], others), {
    never: ['gone'],
    elsewhere: [
      {
        name: 'up',
        count: 7,
        by: [
          { project: 'b', count: 5 },
          { project: 'a', count: 2 },
        ],
      },
    ],
  })
})

test('counts the same failure of one message once', () => {
  const failure = (error: string, hour: number) => ({
    time: new Date(2026, 11, 22, hour).toISOString(),
    message: 'p1',
    prompt: '看首頁',
    tool: 'read_file',
    target: 'x.html',
    error,
  })
  assert.deepEqual(
    failed([failure('gone', 9), failure('other', 10), failure('gone', 11), failure('last', 12)]).map((f) => [
      f.error,
      f.count,
      new Date(f.time).getHours(),
    ]),
    [
      ['last', 1, 12],
      ['gone', 2, 11],
      ['other', 1, 10],
    ],
  )
})

test('puts files under their folders and tools under what they work on', () => {
  const files = fileTree(['a.html', 'features/home/home.html', 'features/home/home.css', 'features/home/home.html'])
  assert.deepEqual(
    files.map((n) => [n.key, n.count]),
    [
      ['features/', 3],
      ['a.html', 1],
    ],
  )
  assert.deepEqual(
    files[0].children![0].children!.map((n) => [n.name, n.count]),
    [
      ['home.html', 2],
      ['home.css', 1],
    ],
  )
  const tools = toolTree(
    ['update_file', 'read_file', 'update_file', 'get_prompt'],
    (k) => k,
    (t) => t,
  )
  assert.deepEqual(
    tools.map((n) => [n.key, n.count]),
    [
      ['group:files', 3],
      ['group:comments', 1],
    ],
  )
  assert.equal(kindOf('sync_design_system'), 'system')
})

test('adds up sizes in place of calls, with what one call makes of it', () => {
  const [group] = toolTree(
    ['read_file', 'read_file'],
    (kind) => kind,
    (tool) => tool,
    [10, 31],
  )
  assert.deepEqual([group.count, group.average, group.children![0].count], [41, 21, 41])
})
