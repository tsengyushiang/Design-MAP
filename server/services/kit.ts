import { listFiles } from '../lib/files.ts'
import { listComponents } from './components.ts'
import { isSystemFile, ownComponents } from './system.ts'
import { readTerminology } from './terminology.ts'
import { readTokens } from './tokens.ts'

/** What is needed to start writing in a project, in one answer instead of a dozen reads. */
export function startingKit(root: string) {
  const own = new Set(ownComponents(root))
  return {
    tokens: Object.fromEntries(readTokens(root).map((t) => [t.name, t.value])),
    components: listComponents(root, root).map(({ name, classes, variants }) => ({
      name,
      from: own.has(name) ? 'project' : 'system',
      classes,
      variants: variants.map((v) => v.id),
    })),
    terminology: readTerminology(root),
    files: listFiles(root).filter((file) => !isSystemFile(file)),
  }
}
