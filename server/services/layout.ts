import path from 'node:path'
import { findingText, type Finding } from '../../shared/layout.ts'
import { stateQuery } from '../../shared/state.ts'
import type { LayoutProblem } from '../../shared/types.ts'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { measure, nameOf, parts, stress } from '../preview/measure.ts'
import { connect, pageAddress, PHONE } from './browser.ts'
import { seen, sought, uncovered, type Sought } from './coverage.ts'
import { currentOf, keepResults, together } from './layoutResults.ts'
import { readMap } from './map.ts'
import { isProject, projectRoot } from './project.ts'
import { screenNames, screenPath } from './screens.ts'

/** Screens and states measured in one call at most. */
const MOST = 100

/** What one page told: its problems, and where its shared parts are. */
interface Told {
  problems: Finding[]
  parts: ReturnType<typeof parts>
  seen: ReturnType<typeof seen>
}

const measureWith = ({ hidden, texts }: Sought) => `(async () => {
  await window.mapSettled
  await document.fonts.ready
  await new Promise((done) => setTimeout(done, 400))
  document.getAnimations().forEach((a) => { try { a.finish() } catch { a.pause() } })
  const nameOf = ${nameOf.toString()}
  const seen = (${seen.toString()})(${JSON.stringify(hidden.map((e) => e.id))}, ${JSON.stringify(texts)})
  const shared = (${parts.toString()})()
  const problems = (${measure.toString()})()
  return { seen, parts: shared, problems }
})()`

// After the measuring, as it changes the page.
const STRESS = `(async () => {
  const nameOf = ${nameOf.toString()}
  return (${stress.toString()})()
})()`

/** Screens whose shared part is elsewhere than on most of the others. */
function apart(screens: Map<string, Told['parts']>): { on: string[]; finding: Finding }[] {
  const kinds = new Set([...screens.values()].flatMap((p) => Object.keys(p)))
  return [...kinds].flatMap((kind) => {
    // A header and a navigation bar are placed by their left edge and width; a button by both edges.
    const measures = kind === 'back button' ? (['x', 'y'] as const) : (['x', 'width'] as const)
    const placed = [...screens].flatMap(([screen, p]) => (p[kind] ? [{ screen, at: p[kind] }] : []))
    const near = (a: (typeof placed)[number]['at'], b: typeof a) => measures.every((m) => Math.abs(a[m] - b[m]) < 4)
    const groups = placed.map(({ at }) => placed.filter((other) => near(at, other.at)))
    const usual = groups.toSorted((a, b) => b.length - a.length)[0]
    // Only where most agree is there a usual place.
    if (!usual || usual.length < 3 || usual.length <= placed.length / 2) return []
    const says = (at: (typeof placed)[number]['at']) => measures.map((m) => `${m} ${at[m]}px`).join(', ')
    const odd = placed.filter(({ at }) => !near(at, usual[0].at))
    return [...Map.groupBy(odd, ({ at }) => says(at))].map(([where, group]) => {
      const on = group.map((g) => g.screen)
      const params = { kind, where, screens: on.join(', '), usual: says(usual[0].at), count: usual.length }
      return { on, finding: { code: 'apart' as const, params } }
    })
  })
}

/**
 * The layout problems of a project's screens, as they start and in each declared state, in words,
 * and what of the measuring did not work. What is told is kept for the app.
 */
export async function measureLayout(project: string, only?: string): Promise<{ text: string; failed?: string }> {
  if (!config.browserUrl) {
    const failed = 'this server has no browser to measure with'
    return { text: `Layout: ${failed}`, failed }
  }
  const root = projectRoot(config.dataDir, project)
  if (!isProject(root)) throw new AppError('noProject', { name: project }, 404)
  const names = screenNames(root)
  if (only && !names.includes(only)) throw new AppError('screenNotFound', {}, 404)
  const states = readMap(root).states ?? {}
  const pages = (only ? [only] : names).flatMap((screen) =>
    [undefined, ...(states[screen] ?? [])].map((state) => ({ screen, state })),
  )
  // Taken before measuring: what changes meanwhile is not what was measured.
  const of = currentOf(root, names, states)
  const look = new Map((only ? [only] : names).map((screen) => [screen, sought(root, screen)]))
  const browser = await connect()
  let told: (Told | Error)[]
  try {
    told = await Promise.all(
      pages.slice(0, MOST).map(async ({ screen, state }) => {
        const query = state ? stateQuery(state) : ''
        try {
          const address = pageAddress(path.basename(root), screenPath(screen), query)
          const [value, more] = (await browser.visit(address, measureWith(look.get(screen)!), STRESS)) as [
            Told | undefined,
            Finding[] | undefined,
          ]
          if (!value?.problems) throw new Error('the page could not be measured')
          return { ...value, problems: [...value.problems, ...(more ?? [])] }
        } catch (error) {
          return error as Error
        }
      }),
    )
  } finally {
    browser.close()
  }
  // Each problem once, with the states it shows in.
  const found = new Map<string, { screen: string; finding: Finding; states: string[] }>()
  const failed: string[] = []
  const shared = new Map<string, Told['parts']>()
  /** Screens of which every state was measured. */
  const whole = new Set(pages.map((p) => p.screen))
  pages.slice(MOST).forEach((p) => whole.delete(p.screen))
  const label = (name: string) => (name ? JSON.stringify(name) : 'as it starts')
  told.forEach((result, i) => {
    const { screen, state } = pages[i]
    if (result instanceof Error) {
      whole.delete(screen)
      failed.push(`${screen} ${label(state?.name ?? '')}: not measured (${result.message})`)
      return
    }
    if (!state) shared.set(screen, result.parts)
    for (const finding of result.problems) {
      // The same one in another state may differ by some pixels only.
      const key = `${screen}: ${findingText(finding)}`.replace(/\d+px/g, '')
      const known = found.get(key) ?? { screen, finding, states: [] }
      known.states.push(state?.name ?? '')
      found.set(key, known)
    }
  })
  const left = pages.length - MOST
  // Only of a screen whose every state was looked at can it be said that none shows something.
  const unseen = new Map(
    [...whole].map((screen) => {
      const shown = told.flatMap((t, i) => (pages[i]?.screen === screen && !(t instanceof Error) ? [t.seen] : []))
      return [screen, uncovered(look.get(screen)!, shown)]
    }),
  )
  const missed = [...unseen].flatMap(([screen, all]) =>
    all.map(
      ({ kind, name }) =>
        `- ${screen}: ${kind === 'text' ? `text ${JSON.stringify(name)} its script writes` : `hidden element ${JSON.stringify(name)}`}`,
    ),
  )
  const between = only ? [] : apart(shared)
  const problems = [...found.values()]
  // What was found is kept also where a state of the screen was not measured; clean only when all were.
  const kept = [...new Set(pages.map((p) => p.screen))].flatMap((screen) => {
    const own: LayoutProblem[] = problems
      .filter((p) => p.screen === screen)
      .map(({ finding, states }) => ({ ...finding, states }))
    const kept = { of: of[screen], problems: own, uncovered: unseen.get(screen) }
    return own.length || whole.has(screen) ? [[screen, kept]] : []
  })
  keepResults(root, {
    screens: Object.fromEntries(kept),
    ...(!only && {
      between: {
        of: together(of),
        screens: Object.fromEntries(
          names.flatMap((name) => {
            const own = between.filter((b) => b.on.includes(name)).map((b) => ({ ...b.finding, states: [''] }))
            return own.length ? [[name, own]] : []
          }),
        ),
      },
    }),
  })
  const text = [
    `Layout at ${PHONE.width}px (${Math.min(pages.length, MOST)} screens and states measured): ${found.size || 'no'} problem(s)`,
    ...problems.map(
      ({ screen, finding, states }) => `- ${screen}: ${findingText(finding)} [${states.map(label).join(', ')}]`,
    ),
    ...(between.length ? ['Between screens:', ...between.map((b) => `- ${findingText(b.finding)}`)] : []),
    ...(missed.length
      ? ['Not shown in any state (declare them with set_states; storage and hash give sample data):', ...missed]
      : []),
    ...failed,
    ...(left > 0 ? [`${left} more not measured: pass screen`] : []),
  ].join('\n')
  return { text, ...(failed.length && { failed: failed.join('; ') }) }
}
