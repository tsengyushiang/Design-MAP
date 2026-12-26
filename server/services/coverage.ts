import fs from 'node:fs'
import path from 'node:path'
import type { Uncovered } from '../../shared/types.ts'
import { attr, bodyElements, descendants, textOf, type Element as Parsed } from '../lib/html.ts'
import { screenPath } from './screens.ts'

/**
 * What of a screen there is to see beside how it starts: its elements that start hidden, and the
 * texts its script puts into an element. What no declared state shows of these is told of.
 */

/** What a person knows a hidden element by: its label or heading, and what the code calls it. */
function blockName(el: Parsed): string {
  const heading = descendants(el).find((e) => /^h[1-6]$/.test(e.tagName))
  const label = attr(el, 'aria-label') || (heading && textOf(heading)) || textOf(el).slice(0, 24)
  const ref = attr(el, 'id') || attr(el, 'data-map-key')
  return [label, ref].filter(Boolean).join(' · ') || el.tagName
}

const LITERAL = String.raw`'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\x60(?:[^\x60\\$]|\\.)*\x60`
/** A text that is the whole of what is assigned: alone, or one of two by a condition. Not a part of one. */
const ASSIGNED = new RegExp(
  String.raw`\.(?:textContent|innerText)\s*=(?!=)\s*(?:[^'"\x60\n;?+]*\?\s*(${LITERAL})\s*:\s*(${LITERAL})|(${LITERAL}))(?!\s*\+)`,
  'g',
)

export function assignedTexts(script: string): string[] {
  const found = [...script.matchAll(ASSIGNED)]
    .flatMap((match) => match.slice(1))
    .flatMap((literal) => (literal ? [literal.slice(1, -1).replace(/\\(.)/g, '$1')] : []))
  // A sign, as ✕, says nothing a state would have to show.
  return [...new Set(found.map((text) => text.replace(/\s+/g, ' ').trim()).filter((text) => /\p{L}/u.test(text)))]
}

export interface Sought {
  hidden: { id: string; name: string; inside: string[] }[]
  texts: string[]
}

export function sought(root: string, screen: string): Sought {
  const read = (file: string) => {
    const full = path.join(root, file)
    return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : ''
  }
  // One that holds a component's words, for its script to take, is data and not there to be seen.
  const elements = bodyElements(read(screenPath(screen))).filter(
    (e) => attr(e, 'hidden') !== undefined && attr(e, 'data-map-prop') === undefined,
  )
  const hidden = elements.flatMap((el) => {
    const id = attr(el, 'data-map-id')
    if (!id) return []
    const inside = elements.filter((other) => other !== el && descendants(other).includes(el))
    return [{ id, name: blockName(el), inside: inside.flatMap((other) => attr(other, 'data-map-id') ?? []) }]
  })
  return { hidden, texts: assignedTexts(read(screenPath(screen).replace(/html$/, 'js'))) }
}

/** Runs in the page, as its source: which of them can be seen there. */
export const seen = (ids: string[], texts: string[]) => {
  const visible = (el: Element) => el.checkVisibility({ visibilityProperty: true })
  const shown = [...document.body.querySelectorAll('*')]
    .filter((el) => !el.matches('script, style') && visible(el))
    .map((el) =>
      [...el.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent)
        .join(''),
    )
    .join('\n')
    .replace(/[^\S\n]+/g, ' ')
  return {
    ids: ids.filter((id) => [...document.querySelectorAll(`[data-map-id="${CSS.escape(id)}"]`)].some(visible)),
    texts: texts.filter((text) => shown.includes(text)),
  }
}

/** What none of the states measured showed. Within an element never shown, only that one is named. */
export function uncovered({ hidden, texts }: Sought, shown: { ids: string[]; texts: string[] }[]): Uncovered[] {
  const ids = new Set(shown.flatMap((s) => s.ids))
  const said = new Set(shown.flatMap((s) => s.texts))
  return [
    ...hidden
      .filter((e) => !ids.has(e.id) && e.inside.every((outer) => ids.has(outer)))
      .map((e) => ({ kind: 'element' as const, name: e.name })),
    ...texts.filter((text) => !said.has(text)).map((name) => ({ kind: 'text' as const, name })),
  ]
}
