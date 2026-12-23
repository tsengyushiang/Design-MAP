import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { REGION_TYPES } from '../../shared/constants.ts'
import type { Interaction, RegionType, SiteMap } from '../../shared/types.ts'
import { AppError } from '../lib/errors.ts'
import { writeJson } from '../lib/files.ts'
import { attr, bodyElements, textOf } from '../lib/html.ts'
import { screenFile, screenNames } from './screens.ts'

const storedMap = z.object({
  start: z.string().optional(),
  screens: z.array(z.object({ id: z.string(), kind: z.enum(['page', 'modal']) })).optional(),
  interactions: z
    .array(
      z.object({
        id: z.string(),
        from: z.string(),
        element: z.string(),
        trigger: z.literal('click').default('click'),
        type: z.enum(['open-modal', 'navigate', ...REGION_TYPES]),
        targets: z.array(z.string()).optional(),
        to: z.string(),
        description: z.string().default(''),
      }),
    )
    .optional(),
})

export function checkMap(text: string) {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new AppError('mapNotJson')
  }
  const parsed = storedMap.safeParse(data)
  if (!parsed.success) throw new AppError('invalidMap', { detail: z.prettifyError(parsed.error) })
  return parsed.data
}

function readStored(root: string): z.infer<typeof storedMap> {
  const file = path.join(root, 'map.json')
  if (!fs.existsSync(file)) return {}
  try {
    return checkMap(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    console.error((error as Error).message)
    return {}
  }
}

export function readMap(root: string): SiteMap {
  const stored = readStored(root)
  const names = screenNames(root)
  return {
    start: names.includes(stored.start ?? '') ? stored.start! : names.includes('home') ? 'home' : (names[0] ?? ''),
    screens: names.map((id) => ({
      id,
      file: `screens/${id}.html`,
      kind: stored.screens?.find((s) => s.id === id)?.kind ?? 'page',
    })),
    interactions: stored.interactions ?? [],
  }
}

/** Adds the tag and text of each interaction's element. */
export function describeElements(root: string, map: SiteMap): SiteMap {
  const interactions = map.interactions.map((link) => {
    const file = path.join(root, 'screens', `${link.from}.html`)
    const source = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
    const found = new Map(bodyElements(source).map((e) => [attr(e, 'data-map-id'), e]))
    const describe = (id: string) => {
      const element = found.get(id)
      return { id, tag: element?.tagName ?? '', text: element ? textOf(element).slice(0, 60) : '' }
    }
    const { tag, text } = describe(link.element)
    const targetBlocks = link.targets?.map(describe)
    return { ...link, elementTag: tag, elementText: text, ...(targetBlocks && { targetBlocks }) }
  })
  return { ...map, interactions }
}

export const writeMap = (root: string, map: SiteMap) => writeJson(path.join(root, 'map.json'), map)

export function setKind(root: string, name: string, kind = 'page') {
  if (kind !== 'page' && kind !== 'modal') throw new AppError('badKind')
  const map = readMap(root)
  const screen = map.screens.find((s) => s.id === name)
  if (!screen) throw new AppError('screenNotFound', {}, 404)
  screen.kind = kind
  writeMap(root, map)
}

export function setStart(root: string, name: string) {
  const map = readMap(root)
  if (!map.screens.some((s) => s.id === name)) throw new AppError('screenNotFound', {}, 404)
  writeMap(root, { ...map, start: name })
}

const isRegion = (type: string): type is RegionType => (REGION_TYPES as readonly string[]).includes(type)

const nextId = (interactions: Interaction[]) => `i${Math.max(0, ...interactions.map((i) => Number(i.id.slice(1)))) + 1}`

const elementIds = (root: string, screen: string) =>
  new Set(bodyElements(fs.readFileSync(screenFile(root, screen), 'utf8')).map((e) => attr(e, 'data-map-id')))

/** Checks that an interaction points at things that exist. */
function checkInteraction(root: string, map: SiteMap, next: Interaction) {
  const screens = map.screens.map((s) => s.id)
  if (!screens.includes(next.from) || !screens.includes(next.to)) throw new AppError('screenNotFound', {}, 404)
  if (!['open-modal', 'navigate', ...REGION_TYPES].includes(next.type)) throw new AppError('badLinkType')
  const ids = elementIds(root, next.from)
  if (!ids.has(next.element)) throw new AppError('elementNotOnScreen', {}, 404)
  if (!isRegion(next.type)) return
  if (!next.targets?.length) throw new AppError('targetsNeeded')
  const missing = next.targets.find((id) => !ids.has(id))
  if (missing) throw new AppError('targetNotFound', { id: missing }, 404)
}

export function saveInteraction(root: string, input: Partial<Interaction>): Interaction {
  const map = readMap(root)
  const old = map.interactions.find((i) => i.id === input.id)
  if (input.id && !old) throw new AppError('interactionNotFound', {}, 404)
  const given = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined))
  const next = {
    trigger: 'click',
    description: '',
    ...old,
    ...given,
    id: old?.id ?? nextId(map.interactions),
  } as Interaction
  // A change of blocks stays on its screen.
  if (isRegion(next.type)) next.to = next.from
  else delete next.targets
  checkInteraction(root, map, next)
  map.interactions = old ? map.interactions.map((i) => (i === old ? next : i)) : [...map.interactions, next]
  writeMap(root, map)
  return next
}

/** Replaces everything a click on one element does to blocks. Empty lists remove it. */
export function setRegionActions(
  root: string,
  from: string,
  element: string,
  targets: Partial<Record<RegionType, string[]>>,
  description = '',
) {
  const all = REGION_TYPES.flatMap((type) => targets[type] ?? [])
  if (new Set(all).size !== all.length) throw new AppError('targetConflict')
  const map = readMap(root)
  const kept = map.interactions.filter((i) => !(i.from === from && i.element === element && isRegion(i.type)))
  for (const type of REGION_TYPES) {
    if (!targets[type]?.length) continue
    const next: Interaction = {
      id: nextId(kept),
      from,
      element,
      trigger: 'click',
      type,
      to: from,
      targets: targets[type],
      description,
    }
    checkInteraction(root, map, next)
    kept.push(next)
  }
  writeMap(root, { ...map, interactions: kept })
}

export function deleteInteraction(root: string, id: string) {
  const map = readMap(root)
  writeMap(root, { ...map, interactions: map.interactions.filter((i) => i.id !== id) })
}
