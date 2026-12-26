import { createHash } from 'node:crypto'
import path from 'node:path'
import type { LayoutProblem, ScreenState, Uncovered } from '../../shared/types.ts'
import { readJson, writeJson } from '../lib/files.ts'
import { screenPath } from './screens.ts'
import { pageRevisions, snapshot } from './snapshot.ts'

/**
 * What the last measuring of each screen told, for the app. Each is kept with what the screen was
 * made of then, and counts only while that is so: of an earlier version nothing is told.
 */
const FILE = '.map/layout.json'

interface Kept {
  of: string
  problems: LayoutProblem[]
  /** Unknown when not every state of the screen could be looked at. */
  uncovered?: Uncovered[]
}

export interface Results {
  screens: Record<string, Kept>
  /** What was told by comparing the screens, which holds while none of them differs. */
  between?: { of: string; screens: Record<string, LayoutProblem[]> }
}

/** Screen name to what it is made of: its files, the shared ones and its declared states. */
export function madeOf(
  names: string[],
  states: Record<string, ScreenState[]> | undefined,
  revisions: Record<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    names.map((name) => [name, `${revisions[screenPath(name)]} ${JSON.stringify(states?.[name] ?? [])}`]),
  )
}

export const currentOf = (root: string, names: string[], states?: Record<string, ScreenState[]>) =>
  madeOf(names, states, pageRevisions(snapshot(root), names.map(screenPath)))

export const together = (of: Record<string, string>) => createHash('sha1').update(JSON.stringify(of)).digest('hex')

const read = (root: string) => readJson<Results>(path.join(root, FILE), { screens: {} })

/** Takes the place of what was kept of these screens. */
export function keepResults(root: string, { screens, between }: Results) {
  const kept = read(root)
  writeJson(path.join(root, FILE), { screens: { ...kept.screens, ...screens }, between: between ?? kept.between })
}

/** Screen name to the problems found on it as it is now. */
export function layoutProblems(root: string, of: Record<string, string>): Record<string, LayoutProblem[]> {
  const { screens, between } = read(root)
  const apart = between?.of === together(of) ? between.screens : {}
  return Object.fromEntries(
    Object.entries(of).flatMap(([name, now]) => {
      const own = screens[name]?.of === now ? screens[name].problems : []
      const all = [...own, ...(apart[name] ?? [])]
      return all.length ? [[name, all]] : []
    }),
  )
}

/** Screen name to what no state of it, as it is now, was found to show. */
export function notCovered(root: string, of: Record<string, string>): Record<string, Uncovered[]> {
  const { screens } = read(root)
  return Object.fromEntries(
    Object.entries(of).flatMap(([name, now]) => {
      const found = screens[name]?.of === now ? screens[name].uncovered : undefined
      return found?.length ? [[name, found]] : []
    }),
  )
}
