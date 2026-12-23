import type { CommentRef } from '../../../shared/types.ts'

/** A place in a comment still to be chosen on the screen. Chinese input methods type it wide. */
export const EMPTY = /<>|＜＞/

export interface Writing {
  text: string
  /** The places chosen so far. Each appears in the text as <label>. */
  refs: CommentRef[]
}

export const NOTHING: Writing = { text: '', refs: [] }

/** Puts an element into the first empty place. Returns the new writing and where to go on typing. */
export function fill(writing: Writing, id: string, screen: string, name: string) {
  const at = writing.text.search(EMPTY)
  const same = writing.refs.find((r) => r.id === id && r.screen === screen)
  const plain = name.replace(/[<>＜＞]/g, '').trim()
  // Two elements with the same words need different names.
  let label = same?.label ?? plain
  for (let n = 2; !same && writing.refs.some((r) => r.label === label); n++) label = `${plain} ${n}`
  const text = writing.text.slice(0, at) + `<${label}>` + writing.text.slice(at + 2)
  const refs = same ? writing.refs : [...writing.refs, { id, screen, label }]
  return { writing: { text, refs }, caret: at + label.length + 2 }
}

/** The places that are still mentioned. */
export const mentioned = ({ text, refs }: Writing) => refs.filter((r) => text.includes(`<${r.label}>`))
