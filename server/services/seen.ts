import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { componentDir } from './components.ts'
import { TERMINOLOGY_FILE } from './terminology.ts'
import { YAML_FILE } from './tokens.ts'

/**
 * Which version of each file a message's calls last read or wrote, so that a whole file is never
 * written over what someone else changed since. Kept in memory, like the turns.
 */
type Files = Map<string, string>

const KEPT = 500
const messages = new Map<string, Files>()

/** IDs are the server's own, and are carried over by a write: they make no other version. */
function version(file: string): string {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return ''
  const content = fs.readFileSync(file, 'utf8').replace(/ data-map-id="[^"]*"/g, '')
  return createHash('sha1').update(content).digest('hex')
}

type Said = Record<string, unknown>

/** The files a read asked for: one, or several. */
const asked = (project: string, said: Said) =>
  ((said.files as string[] | undefined) ?? (said.file ? [said.file as string] : [])).map((file) =>
    path.resolve(project, file),
  )

/** The files of a component: of the project's copy, and of the design system. */
const parts = (project: string, name: string) =>
  [project, config.systemDir].flatMap((root) =>
    ['html', 'css', 'js'].map((e) => path.join(root, componentDir(root, name), `${name}.${e}`)),
  )

const both = (project: string, file: string) => [path.join(project, file), path.join(config.systemDir, file)]

/** What a call shows its agent. */
const READ: Record<string, (project: string, said: Said) => string[]> = {
  // Parts of a page are not the whole of it.
  read_file: (project, said) => (said.element ? [] : asked(project, said)),
  get_component: (project, said) => {
    const asked = said.parts as string[] | undefined
    return parts(project, said.name as string).filter(
      (file) => !asked?.length || asked.includes(path.extname(file).slice(1)),
    )
  },
  list_tokens: (project) => both(project, YAML_FILE),
  get_terminology: (project) => both(project, TERMINOLOGY_FILE),
}

/** What a call writes as a whole, over whatever is there. */
const WRITES: Record<string, (project: string, said: Said) => string[]> = {
  update_file: (project, said) => [
    // Base styles are written to the design system.
    path.resolve(said.file === 'styles/base.css' ? config.systemDir : project, said.file as string),
  ],
  import_project: (project, said) => (said.files as { file: string }[]).map((f) => path.resolve(project, f.file)),
  update_component: (project, said) => {
    const name = said.name as string
    const own = componentDir(project, name).startsWith('project-components/')
    const root = own ? project : config.systemDir
    return ['html', 'css', 'js']
      .filter((e) => said[e] !== undefined)
      .map((e) => path.join(root, componentDir(root, name), `${name}.${e}`))
  },
  save_tokens: () => [path.join(config.systemDir, YAML_FILE)],
  save_terminology: () => [path.join(config.systemDir, TERMINOLOGY_FILE)],
}

/**
 * Runs a call of a message, refusing a whole-file write of a file that changed since the message
 * last saw it. What the call itself changes, the server's rewrites included, is not news to it.
 */
export function guarded<T>(
  message: string,
  project: string,
  tool: string,
  said: Said,
  run: () => T,
  after: () => void,
) {
  const files: Files = messages.get(message) ?? new Map()
  for (const file of WRITES[tool]?.(project, said) ?? []) {
    const known = files.get(file)
    if (known === undefined || known === version(file)) continue
    // There is nothing to read of a file that is gone: saying it once is enough.
    if (!version(file)) files.delete(file)
    throw new AppError('changedSince', { file: path.relative(project, file).replaceAll('\\', '/') })
  }
  // A file already behind stays so, even when an edit of parts of it goes through.
  const current = [...files].filter(([file, known]) => version(file) === known).map(([file]) => file)
  let result: T
  try {
    result = run()
  } catch (error) {
    if (tool === 'read_file') for (const file of asked(project, said)) files.delete(file)
    throw error
  }
  after()
  const touched = [...current, ...(READ[tool]?.(project, said) ?? []), ...(WRITES[tool]?.(project, said) ?? [])]
  for (const file of touched) files.set(file, version(file))
  messages.delete(message)
  messages.set(message, files)
  if (messages.size > KEPT) messages.delete(messages.keys().next().value!)
  return result
}
