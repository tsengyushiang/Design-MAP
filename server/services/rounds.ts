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
  /** The saved version that was brought back, when this is a restore. */
  from?: number
}

const readSent = (root: string) => readJson<Sent[]>(file(root), [])

export function startRound(root: string, base: number, requests: RoundRequest[]) {
  writeJson(file(root), [...readSent(root), { time: new Date().toISOString(), base, requests }])
}

export function startRestore(root: string, base: number, from: number) {
  writeJson(file(root), [...readSent(root), { time: new Date().toISOString(), base, requests: [], from }])
}

/** The first version is where the project stood before anything was asked. */
export function listRounds(root: string): Round[] {
  const versions = listVersions(root)
  if (!versions.length) return []
  const sent = readSent(root)
  const latest = versions.at(-1)!.number
  const starts: Sent[] = [{ time: versions[0].time, base: 0, requests: [] }, ...sent]
  const rounds: Round[] = []
  for (const [i, { time, base, requests, from }] of starts.entries()) {
    const end = starts[i + 1]?.base ?? latest
    const files = base && end > base ? diffFiles(versionRoot(root, base), versionRoot(root, end)) : []
    // The saved version is told to the user by the number of the round it was in.
    const restored = from === undefined ? undefined : (rounds.find((r) => r.end >= from)?.number ?? 1)
    rounds.push({ number: i + 1, time, requests, base, end, files, ...(restored && { restored }) })
  }
  return rounds
}
