export interface Node {
  /** The path of a file, a folder ending in "/", the name of a tool, or "group:<kind>". */
  key: string
  name: string
  count: number
  children?: Node[]
}

/** The most first; equals in the order of their names. */
const sorted = (nodes: Node[]) => nodes.toSorted((a, b) => b.count - a.count || a.name.localeCompare(b.name))

/** Changed files under their folders. `files` names one once for each call that changed it. */
export function fileTree(files: string[], folder = ''): Node[] {
  const under = new Map<string, string[]>()
  for (const file of files) {
    const rest = file.slice(folder.length)
    const cut = rest.indexOf('/')
    const name = cut < 0 ? rest : rest.slice(0, cut + 1)
    under.set(name, [...(under.get(name) ?? []), file])
  }
  return sorted(
    [...under].map(([name, inside]) => {
      const key = folder + name
      return { key, name, count: inside.length, ...(name.endsWith('/') && { children: fileTree(inside, key) }) }
    }),
  )
}

/** What a tool works on, by its name. The first that matches counts. */
const KINDS: [string, RegExp][] = [
  ['comments', /comment|get_prompt/],
  ['components', /component/],
  ['system', /token|terminology|design_system/],
  ['steps', /interaction|set_start|get_map/],
  ['screens', /screen/],
  ['files', /file|upload_asset/],
  ['project', /project|context|brief/],
]

export const kindOf = (tool: string) => KINDS.find(([, names]) => names.test(tool))?.[0] ?? 'other'

/** Tools under what they work on. `tools` names one once for each call. */
export function toolTree(tools: string[], kindName: (kind: string) => string, toolName: (tool: string) => string) {
  const kinds = new Map<string, Map<string, number>>()
  for (const tool of tools) {
    const kind = kindOf(tool)
    const found = kinds.get(kind) ?? new Map<string, number>()
    kinds.set(kind, found.set(tool, (found.get(tool) ?? 0) + 1))
  }
  return sorted(
    [...kinds].map(([kind, found]) => ({
      key: `group:${kind}`,
      name: kindName(kind),
      count: [...found.values()].reduce((a, b) => a + b),
      children: sorted([...found].map(([tool, count]) => ({ key: tool, name: toolName(tool), count }))),
    })),
  )
}
