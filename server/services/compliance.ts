import fs from 'node:fs'
import path from 'node:path'
import type { Problem, Term } from '../../shared/types.ts'
import { AppError } from '../lib/errors.ts'
import { listFiles } from '../lib/files.ts'
import { allElements, attr, bodyElements, fragmentRoot, skeleton, visibleTexts } from '../lib/html.ts'
import { screenFile, screenNames } from './screens.ts'
import { parseTerms, readTerminology } from './terminology.ts'

const STYLESHEETS = ['../styles/components.css', '../styles/tokens.css']

interface Rules {
  terms: Term[]
  /** Name to source of every shared component. */
  components: Map<string, string>
}

export function systemRules(system: string): Rules {
  let terms: Term[] = []
  try {
    terms = parseTerms(readTerminology(system))
  } catch {
    // A broken list bans nothing. Saving it through the app is validated.
  }
  const components = new Map(
    listFiles(system, 'components')
      .filter((f) => f.endsWith('.html'))
      .map((f) => [f.slice(11, -5), fs.readFileSync(path.join(system, f), 'utf8')]),
  )
  return { terms, components }
}

/** Chinese and Japanese have no spaces between words, so there the text only has to contain it. */
function uses(text: string, word: string): boolean {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(word)) return text.includes(word)
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(text)
}

/** Everything about one screen that goes against the design system. */
export function checkScreen(source: string, { terms, components }: Rules): Problem[] {
  const problems: Problem[] = []
  const elements = allElements(source)

  const sheets = elements
    .filter((el) => el.tagName === 'link' && /\bstylesheet\b/i.test(attr(el, 'rel') ?? ''))
    .map((el) => attr(el, 'href') ?? '')
  if ([...sheets].sort().join() !== STYLESHEETS.join()) problems.push({ code: 'screenStylesheets', params: {} })
  if (elements.some((el) => el.tagName === 'style')) problems.push({ code: 'screenStyleTag', params: {} })
  const styled = elements.find((el) => attr(el, 'style') !== undefined)
  if (styled) problems.push({ code: 'screenStyleAttribute', params: { tag: styled.tagName } })

  const texts = visibleTexts(source)
  for (const term of terms) {
    for (const word of term.avoid) {
      if (word && texts.some((text) => uses(text, word))) {
        const use = Object.values(term.words).join(' / ')
        problems.push({ code: 'screenAvoidedWord', params: { word, use } })
      }
    }
  }

  const wrong = new Set<string>()
  for (const el of bodyElements(source)) {
    const name = attr(el, 'data-map-component')
    if (name === undefined) continue
    const component = components.get(name)
    if (!component || skeleton(el) !== skeleton(fragmentRoot(component))) wrong.add(name)
  }
  for (const name of wrong) problems.push({ code: 'screenComponent', params: { name } })
  return problems
}

/** Screen name to its problems. Screens that follow the system are left out. */
export function checkScreens(system: string, project: string): Record<string, Problem[]> {
  const rules = systemRules(system)
  const found = screenNames(project).map((name): [string, Problem[]] => {
    try {
      return [name, checkScreen(fs.readFileSync(screenFile(project, name), 'utf8'), rules)]
    } catch {
      return [name, []]
    }
  })
  return Object.fromEntries(found.filter(([, problems]) => problems.length))
}

/** Refuses a screen or template that an agent wants to write against the system. */
export function assertFollowsSystem(system: string, source: string) {
  const [first] = checkScreen(source, systemRules(system))
  if (first) throw new AppError(first.code, first.params)
}
