import type { Problem, Term } from '../../shared/types.ts'
import { AppError } from '../lib/errors.ts'
import { allElements, attr, visibleTexts } from '../lib/html.ts'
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

/** Refuses a screen that an agent wants to write against the system. */
export function assertFollowsSystem(system: string, source: string) {
  const [first] = checkScreen(source, systemRules(system))
  if (first) throw new AppError(first.code, first.params)
}
