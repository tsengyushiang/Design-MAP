import path from 'node:path'
import type { Round, RoundRequest } from '../../shared/types.ts'
import { readJson, writeJson } from '../lib/files.ts'
import { diffFiles, listVersions, versionRoot } from './history.ts'

/**
 * A version as the user sees it: what was asked in one prompt, and everything that changed
 * until the next one. The files are saved far more often; those saves stay behind the scenes.
 */
const file = (root: string) => path.join(root, '.map', 'rounds.json')

interface Sent {
  time: string
  /** The saved version the prompt was about. */
  base: number
  requests: RoundRequest[]
}

const readSent = (root: string) => readJson<Sent[]>(file(root), [])

export function startRound(root: string, base: number, requests: RoundRequest[]) {
  writeJson(file(root), [...readSent(root), { time: new Date().toISOString(), base, requests }])
}

/** The first version is where the project stood before anything was asked. */
export function listRounds(root: string): Round[] {
  const versions = listVersions(root)
  if (!versions.length) return []
  const sent = readSent(root)
  const latest = versions.at(-1)!.number
  const starts = [{ time: versions[0].time, base: 0, requests: [] as RoundRequest[] }, ...sent]
  return starts.map(({ time, base, requests }, i) => {
    const end = starts[i + 1]?.base ?? latest
    const files = base && end > base ? diffFiles(versionRoot(root, base), versionRoot(root, end)) : []
    return { number: i + 1, time, requests, base, end, files }
  })
}
