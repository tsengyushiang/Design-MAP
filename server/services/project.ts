import fs from 'node:fs'
import path from 'node:path'
import { AppError } from '../lib/errors.ts'
import { writeAtomic } from '../lib/files.ts'
import { writeIndex } from './screens.ts'
import { defaultTerminology, projectFiles } from './templates.ts'

/** Turns what the user typed into a project folder. */
export function projectRoot(dataDir: string | null, input: string): string {
  if (!dataDir) {
    if (!path.isAbsolute(input)) throw new AppError('fullPathNeeded')
    return path.resolve(input)
  }
  if (!/^[^./\\][^/\\]*$/.test(input)) throw new AppError('badProjectName')
  return path.join(dataDir, input)
}

/** The design system is copied in next, by applySystem. */
export function createProject(root: string) {
  // What is left of a project that is gone shows in no list, so it must not hold on to the name.
  const found = fs.existsSync(root) ? fs.readdirSync(root) : []
  if (!found.every((name) => name === 'index.html' || name === '.map') || isProject(root)) {
    throw new AppError('projectNotEmpty')
  }
  for (const [file, content] of Object.entries(projectFiles)) writeAtomic(path.join(root, file), content)
  writeAtomic(path.join(root, 'terminology.yaml'), defaultTerminology)
  fs.mkdirSync(path.join(root, 'assets'), { recursive: true })
  writeIndex(root)
}

/** A folder with feature pages, or with the screens of an earlier release. */
export const isProject = (root: string) =>
  fs.existsSync(path.join(root, 'features')) || fs.existsSync(path.join(root, 'screens'))

export function assertProject(root: string) {
  if (!isProject(root)) throw new AppError('notAProject')
}
