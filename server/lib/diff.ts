import type { DiffLine } from '../../shared/types.ts'

const lines = (text: string) => (text ? text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n') : [])

/** Every line of both texts, marked as kept, added or removed (longest common subsequence). */
function compareLines(before: string[], after: string[]): DiffLine[] {
  // common[i][j]: how many lines before[i..] and after[j..] share.
  const common = Array.from({ length: before.length + 1 }, () => new Array<number>(after.length + 1).fill(0))
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      common[i][j] = before[i] === after[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1])
    }
  }
  const out: DiffLine[] = []
  let [i, j] = [0, 0]
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      out.push({ type: 'same', text: before[i++] })
      j++
    } else if (i < before.length && (j === after.length || common[i + 1][j] >= common[i][j + 1])) {
      out.push({ type: 'removed', text: before[i++] })
    } else {
      out.push({ type: 'added', text: after[j++] })
    }
  }
  return out
}

/** The changed lines with a few around them. A `gap` stands for the lines left out. */
export function diffLines(before: string, after: string, context = 3): DiffLine[] {
  const all = compareLines(lines(before), lines(after))
  const kept = all.map((_line, at) =>
    all.slice(Math.max(0, at - context), at + context + 1).some((line) => line.type !== 'same'),
  )
  return all.flatMap((line, at): DiffLine[] => {
    if (kept[at]) return [line]
    return kept[at - 1] || (at === 0 && kept.some(Boolean)) ? [{ type: 'gap', text: '' }] : []
  })
}
