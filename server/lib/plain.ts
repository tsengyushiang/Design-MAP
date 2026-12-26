import { AppError } from './errors.ts'
import type { Edit as Replacement } from './edits.ts'
import { allElements, applyEdits, attr, keyOf, setAttribute, signature, textOf, type Element } from './html.ts'

/**
 * A page without the attributes the platform and its comments put on elements, and editing it as
 * such: what an element had is put back on it.
 */
const GENERATED = ['data-map-id', 'data-map-rev']
const NAMES_GENERATED = /data-map-(?:id|rev)\s*=/

interface Range {
  start: number
  end: number
}

/** Where those attributes are, each with the space before it. */
function generated(source: string): Range[] {
  return allElements(source)
    .flatMap((el) =>
      GENERATED.flatMap((name) => {
        const at = el.sourceCodeLocation?.attrs?.[name]
        if (!at) return []
        let start = at.startOffset
        while (/\s/.test(source[start - 1])) start--
        return [{ start, end: at.endOffset }]
      }),
    )
    .sort((a, b) => a.start - b.start)
}

/** The source between two places, without the generated attributes. */
export function plain(source: string, from = 0, to = source.length): string {
  let text = ''
  let at = from
  for (const cut of generated(source)) {
    if (cut.end <= from || cut.start >= to) continue
    text += source.slice(at, cut.start)
    at = cut.end
  }
  return text + source.slice(at, to)
}

/** The place in the source of each character of the plain text. */
function places(source: string): number[] {
  const found: number[] = []
  const cuts = generated(source)
  for (let i = 0, next = 0; i < source.length; i++) {
    if (cuts[next] && i === cuts[next].start) {
      i = cuts[next++].end - 1
      continue
    }
    found.push(i)
  }
  return found
}

const tagged = (source: string, from: number, to: number): Element[] =>
  allElements(source)
    .filter((el) => {
      const tag = el.sourceCodeLocation?.startTag
      return !!tag && tag.startOffset < to && tag.endOffset > from
    })
    .sort((a, b) => a.sourceCodeLocation!.startOffset - b.sourceCodeLocation!.startOffset)

const own = (el: Element) =>
  JSON.stringify(
    el.attrs
      .filter((a) => !a.name.startsWith('data-map-'))
      .map((a) => `${a.name}=${a.value}`)
      .sort(),
  )

/** How surely an element of the new text is one of the old; 0 when it is another. */
function alike(was: Element, is: Element): number {
  const id = attr(is, 'data-map-id')
  if (id !== undefined) return id === attr(was, 'data-map-id') ? 100 : 0
  const [a, b] = [keyOf(was), keyOf(is)]
  if (a && b) return a === b ? 40 : 0
  if (was.tagName !== is.tagName) return 0
  // All of it the same counts for far more than the same place, so that what moved is followed.
  if (signature(was) === signature(is)) return textOf(was) === textOf(is) ? 20 : 6
  if (a || b) return 1
  return was.attrs.length && own(was) === own(is) ? 4 : 2
}

/** Which element of the old text each of the new one is: in order first, then those that moved. */
function pair(was: Element[], is: Element[]): [Element, Element][] {
  const best = Array.from({ length: was.length + 1 }, () => new Array<number>(is.length + 1).fill(0))
  for (let i = was.length - 1; i >= 0; i--) {
    for (let j = is.length - 1; j >= 0; j--) {
      const same = alike(was[i], is[j])
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], same ? best[i + 1][j + 1] + same : 0)
    }
  }
  const pairs: [Element, Element][] = []
  for (let i = 0, j = 0; i < was.length && j < is.length;) {
    const same = alike(was[i], is[j])
    if (same && best[i][j] === best[i + 1][j + 1] + same) pairs.push([was[i++], is[j++]])
    else if (best[i][j] === best[i + 1][j]) i++
    else j++
  }
  const [left, taken] = [new Set(pairs.map((p) => p[0])), new Set(pairs.map((p) => p[1]))]
  for (const el of was) {
    if (left.has(el)) continue
    const moved = is.find((other) => !taken.has(other) && alike(el, other) >= 6)
    if (!moved) continue
    taken.add(moved)
    pairs.push([el, moved])
  }
  return pairs
}

/** `result` is `source` with [start, end) replaced by `length` characters: puts the attributes back. */
function restore(source: string, result: string, start: number, end: number, length: number): string {
  const ids = new Set(allElements(result).flatMap((el) => attr(el, 'data-map-id') ?? []))
  const pairs = pair(tagged(source, start, end), tagged(result, start, start + length))
  return applyEdits(
    result,
    pairs.flatMap(([was, is]) =>
      GENERATED.flatMap((name) => {
        const value = attr(was, name)
        if (value === undefined || attr(is, name) !== undefined) return []
        if (name === 'data-map-id') {
          if (ids.has(value)) return []
          ids.add(value)
        }
        return [setAttribute(result, is, name, value)]
      }),
    ),
  )
}

/**
 * As replaceExact, for a page: old may be written without the generated attributes, and then has to
 * be there once in the page as read without them. Elements that remain keep what they had.
 */
export function replaceInPage(source: string, edits: Replacement[], file: string): string {
  let content = source
  const windows = content.includes('\r\n')
  edits.forEach((edit, i) => {
    let { old, new: next } = edit
    // A script may name them too: what is only in the page as read is looked for there.
    const exact = NAMES_GENERATED.test(old) && content.includes(old)
    const view = exact ? content : plain(content)
    // Agents write plain line ends, whatever the file uses.
    if (windows && !view.includes(old)) {
      old = old.replace(/\r?\n/g, '\r\n')
      next = next.replace(/\r?\n/g, '\r\n')
    }
    const at = view.indexOf(old)
    if (at < 0) throw new AppError('editNotFound', { n: i + 1, file })
    if (view.indexOf(old, at + 1) >= 0) throw new AppError('editNotOnce', { n: i + 1, file })
    const map = exact ? undefined : places(content)
    const start = map ? map[at] : at
    const end = map ? map[at + old.length - 1] + 1 : at + old.length
    const result = content.slice(0, start) + next + content.slice(end)
    content = restore(content, result, start, end, next.length)
  })
  return content
}
