import fs from 'node:fs'
import path from 'node:path'
import { AppError } from '../lib/errors.ts'
import { writeAtomic } from '../lib/files.ts'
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

export function createProject(root: string) {
  if (fs.existsSync(root) && fs.readdirSync(root).length > 0) {
    throw new AppError('projectNotEmpty')
  }
  for (const [file, content] of Object.entries(projectFiles)) writeAtomic(path.join(root, file), content)
  writeAtomic(path.join(root, 'terminology.yaml'), defaultTerminology)
  fs.mkdirSync(path.join(root, 'assets'), { recursive: true })
}

export function assertProject(root: string) {
  if (!fs.existsSync(path.join(root, 'styles/tokens.css')) || !fs.existsSync(path.join(root, 'screens'))) {
    throw new AppError('notAProject')
  }
}
