import type { CommentRef, Locator } from '../../../shared/types.ts'

export interface Writing {
  text: string
  /** The elements pointed at. Each appears in the text as [label], and the label starts with its number. */
  refs: CommentRef[]
  /** What was shown when the typing started. */
  on?: string
}

export const NOTHING: Writing = { text: '', refs: [] }

/** The number a place has in the text, and on the screen. */
export const numberOf = (ref: CommentRef) => Number.parseInt(ref.label, 10)

export const locatorOfRef = ({ id, item, key, selector }: CommentRef): Locator => ({ id, item, key, selector })

const same = (ref: CommentRef, at: Locator, screen: string) =>
  ref.screen === screen &&
  ref.id === at.id &&
  ref.item === at.item &&
  ref.key === at.key &&
  ref.selector === at.selector

/** Where places stand in a text, in the order of the text. */
export function tagsIn(text: string, refs: CommentRef[]) {
  const found: { from: number; to: number }[] = []
  for (const { label } of refs) {
    const written = `[${label}]`
    for (let from = text.indexOf(written); from >= 0; from = text.indexOf(written, from + 1))
      found.push({ from, to: from + written.length })
  }
  return found.toSorted((a, b) => a.from - b.from)
}

/** The mark on a place in the preview, which a click takes it out with. */
export const markOfRef = (ref: CommentRef) => `${String.fromCharCode(0x245f + numberOf(ref))} ✕`

/**
 * Puts an element into the text at a position. Returns the new writing, what was added and where to
 * go on typing.
 */
export function insert(writing: Writing, at: number, element: Locator, screen: string, name: string) {
  const refs = mentioned(writing)
  const known = refs.find((r) => same(r, element, screen))
  const number = Math.max(0, ...refs.map(numberOf)) + 1
  const label = known?.label ?? `${number} ${name.replace(/[[\]]/g, '').trim()}`
  const from = Math.min(at, writing.text.length)
  const text = `${writing.text.slice(0, from)}[${label}]${writing.text.slice(from)}`
  const { id, item, key, selector } = element
  const next = known ? refs : [...refs, { id, item, key, selector, screen, label }]
  return { writing: { text, refs: next }, added: `[${label}]`, caret: from + label.length + 2 }
}

/** Takes a place out of the text. */
export const remove = ({ text, refs }: Writing, ref: CommentRef): Writing => ({
  text: text.replaceAll(`[${ref.label}]`, ''),
  refs: refs.filter((r) => r !== ref && r.label !== ref.label),
})

/** The places that are still mentioned. */
export const mentioned = ({ text, refs }: Writing) => refs.filter((r) => text.includes(`[${r.label}]`))
