import type { Rename, SpecFile, Screen } from '../../../shared/types.ts'
import { renamed } from './renamed.ts'

export interface PageName {
  name: string
  /** The page is not there any more. */
  removed?: boolean
}

/**
 * The changed files as the pages people know, each once: any file of a screen's folder stands for
 * that screen. Shared files belong to no page and are left out.
 */
export function pageNames(files: string[], screens: Screen[], spec: SpecFile[], renames: Rename[]) {
  const named = new Map<string, PageName>()
  const specs = new Map<string, PageName>()
  for (const file of files) {
    const folder = /^features\/([^/]+)\//.exec(file)?.[1]
    if (folder) {
      const id = renamed(renames, folder)
      const found = screens.find((s) => s.id === id)
      named.set(id, found ? { name: found.title } : { name: id, removed: true })
    } else if (/^spec\/.+\.html$/.test(file)) {
      const found = spec.find((s) => s.file === file)
      specs.set(
        file,
        found ? { name: found.title } : { name: file.slice(file.lastIndexOf('/') + 1, -5), removed: true },
      )
    }
  }
  return { screens: [...named.values()], spec: [...specs.values()] }
}

/** What changed of the design system, by the names a designer knows. */
export function systemNames(files: string[]) {
  const has = (pattern: RegExp) => files.some((file) => pattern.test(file))
  const components = files.flatMap((file) => /^components\/([^/]+)(\/|\.html$)/.exec(file)?.[1] ?? [])
  return {
    components: [...new Set(components)],
    tokens: has(/^styles\/tokens\./),
    terms: has(/^terminology\.yaml$/),
    styles: has(/^styles\/base\.css$/),
    fonts: has(/^assets\/fonts\//),
  }
}
