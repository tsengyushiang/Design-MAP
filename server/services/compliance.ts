import type { Problem, Term } from '../../shared/types.ts'
import { AppError } from '../lib/errors.ts'
import {
  allElements,
  attr,
  visibleTexts,
  childElements,
  classes,
  descendants,
  type Element,
  fragmentRoot,
} from '../lib/html.ts'
import { componentNames, copiesIn, differs, parsePage, readPart, templateOf, type Parsed } from './components.ts'
import { parseTerms, readTerminology } from './terminology.ts'

interface Rules {
  terms: Term[]
  components: Map<string, Parsed>
}

export function systemRules(system: string): Rules {
  let terms: Term[] = []
  try {
    terms = parseTerms(readTerminology(system))
  } catch {
    // A broken list bans nothing. Saving it through the app is validated.
  }
  const components = new Map(
    componentNames(system).map((name) => [name, parsePage(readPart(system, name, 'html'), name)]),
  )
  return { terms, components }
}

/** Chinese and Japanese have no spaces between words, so there the text only has to contain it. */
function uses(text: string, word: string): boolean {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(word)) return text.includes(word)
  // Making the expression costs far more than using it, and every text of every screen asks.
  let pattern = patterns.get(word)
  if (!pattern) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    patterns.set(word, (pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu')))
  }
  return pattern.test(text)
}
const patterns = new Map<string, RegExp>()

/** The words to avoid that the texts use, each with what to say instead. */
function avoided(texts: string[], terms: Term[]) {
  const approved = terms.flatMap((t) => Object.values(t.words))
  return terms.flatMap((term) =>
    term.avoid.flatMap((word) => {
      if (!word) return []
      // A longer word, approved or avoided itself, can contain it (烘焙度 and 焙度): that is no use of it.
      const longer = [...approved, ...terms.flatMap((t) => t.avoid)].filter((a) => a !== word && a.includes(word))
      const found = texts.some((text) =>
        uses(
          longer.reduce((left, a) => left.replaceAll(a, ' '), text),
          word,
        ),
      )
      return found ? [{ word, use: Object.values(term.words).join(' / ') }] : []
    }),
  )
}

/** The words to avoid that a page shows. */
export const avoidedOn = (source: string, { terms }: Rules) => avoided(visibleTexts(source), terms)

/** Everything about one screen that goes against the design system. */
export function checkScreen(source: string, { terms, components }: Rules): Problem[] {
  const problems: Problem[] = []
  const elements = allElements(source)

  if (elements.some((el) => el.tagName === 'style')) problems.push({ code: 'screenStyleTag', params: {} })
  const styled = elements.find((el) => attr(el, 'style') !== undefined)
  if (styled) problems.push({ code: 'screenStyleAttribute', params: { tag: styled.tagName } })

  for (const params of avoided(visibleTexts(source), terms)) problems.push({ code: 'screenAvoidedWord', params })

  const wrong = new Set<string>()
  for (const el of copiesIn(source)) {
    const name = attr(el, 'data-map-component')!
    const component = components.get(name)
    if (!component || differs(el, templateOf(component, attr(el, 'data-map-variant')))) wrong.add(name)
  }
  for (const name of wrong) problems.push({ code: 'screenComponent', params: { name } })
  return problems
}

/** Parts of a table or a list of choices cannot be components of their own. */
const PARTS = new Set(['tr', 'td', 'th', 'option'])

/**
 * Blocks of one tag and first class are of a kind, also where one lacks a part: it is a variant of
 * the same component. Without a class only the same make-up tells.
 */
const kind = (el: Element) =>
  classes(el).length
    ? `${el.tagName}.${classes(el)[0]}`
    : [el, ...childElements(el)].map((e) => [e.tagName, ...classes(e).sort()].join('.')).join('>')

const partsOf = (el: Element) => childElements(el).map((e) => [e.tagName, ...classes(e).sort()].join('.'))

/**
 * Those of a kind that are built alike: at least two thirds of the parts of the smaller one are in
 * the fullest. Others only share a class, as one for layout.
 */
function builtAlike(group: Element[]): Element[][] {
  if (!group.length) return []
  const fullest = group.reduce((a, b) => (childElements(b).length > childElements(a).length ? b : a))
  const full = partsOf(fullest)
  const like = (el: Element) => {
    const rest = [...full]
    const parts = partsOf(el)
    const shared = parts.filter((part) => rest.includes(part) && rest.splice(rest.indexOf(part), 1)).length
    // One without parts is only like others without any.
    return el === fullest || (parts.length ? shared * 3 >= parts.length * 2 : !full.length)
  }
  return [group.filter(like), ...builtAlike(group.filter((el) => !like(el)))]
}

/**
 * Blocks written out three or more times beside each other that are no component. One that has the
 * outermost class of a component (`used`) is a copy of it written by hand.
 */
export function repeatedBlocks(source: string, used = new Set<string>()): { block: string; count: number }[] {
  const found: { block: string; count: number }[] = []
  const walk = (node: Element) => {
    if (attr(node, 'data-map-component') !== undefined) return
    const alike = new Map<string, Element[]>()
    for (const child of childElements(node)) {
      if (PARTS.has(child.tagName) || attr(child, 'data-map-component') !== undefined) continue
      if (classes(child).some((name) => used.has(name))) continue
      const key = kind(child)
      alike.set(key, [...(alike.get(key) ?? []), child])
    }
    for (const group of [...alike.values()].flatMap(builtAlike)) {
      const [first] = group
      // Something with content of its own, not only links with an icon.
      if (group.length >= 3 && group.some((el) => descendants(el).length >= 4))
        found.push({ block: [first.tagName, ...classes(first).slice(0, 1)].join('.'), count: group.length })
    }
    childElements(node).forEach(walk)
  }
  allElements(source)
    .filter((el) => el.tagName === 'body')
    .forEach(walk)
  return found
}

/** The outermost classes of the components a project has. */
export function componentClasses({ components }: Rules): Set<string> {
  return new Set(
    [...components].flatMap(([name, parsed]) =>
      parsed.variants.length ? classes(fragmentRoot(templateOf(parsed))) : [name],
    ),
  )
}

/**
 * Refuses a write that adds repetition. What was repeated before may stay, so that an older screen
 * can still be worked on.
 */
export function assertNoNewRepeats(system: string, before: string, after: string) {
  const used = componentClasses(systemRules(system))
  // Two places can hold blocks of one name: the larger count is what was there.
  const had = new Map(
    repeatedBlocks(before, used)
      .toSorted((a, b) => a.count - b.count)
      .map((r) => [r.block, r.count]),
  )
  const added = repeatedBlocks(after, used).find((r) => r.count > (had.get(r.block) ?? 0))
  if (added) throw new AppError('repeatedBlock', added)
}

/** Refuses a screen that an agent wants to write against the system. */
export function assertFollowsSystem(system: string, source: string) {
  const [first] = checkScreen(source, systemRules(system))
  if (first) throw new AppError(first.code, first.params)
}
