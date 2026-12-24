import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buckets, ranked } from '../src/features/stats/buckets.ts'

const call = (day: number, hour: number, files: string[] = []) => ({
  time: new Date(2026, 11, day, hour).toISOString(),
  message: 'p1',
  tool: 'update_file',
  files,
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
