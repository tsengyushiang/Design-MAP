export interface Node {
  /** The path of a file, a folder ending in "/", the name of a tool, or "group:<kind>". */
  key: string
  name: string
  count: number
  /** Where the count is a sum of sizes: what one call makes of it. */
  average?: number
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
  ['steps', /interaction|set_start|set_states|get_map/],
  ['screens', /screen/],
  ['files', /file|upload_asset/],
  ['project', /project|context|brief/],
]

export const kindOf = (tool: string) => KINDS.find(([, names]) => names.test(tool))?.[0] ?? 'other'

/**
 * Tools under what they work on. `tools` names one once for each call; with `sizes`, one for each
 * call, the sizes are added up in place of the calls.
 */
export function toolTree(
  tools: string[],
  kindName: (kind: string) => string,
  toolName: (tool: string) => string,
  sizes?: number[],
) {
  const kinds = new Map<string, Map<string, { sum: number; calls: number }>>()
  tools.forEach((tool, i) => {
    const kind = kindOf(tool)
    const found = kinds.get(kind) ?? new Map<string, { sum: number; calls: number }>()
    const old = found.get(tool) ?? { sum: 0, calls: 0 }
    kinds.set(kind, found.set(tool, { sum: old.sum + (sizes?.[i] ?? 1), calls: old.calls + 1 }))
  })
  const row = (key: string, name: string, { sum, calls }: { sum: number; calls: number }) => ({
    key,
    name,
    count: sum,
    ...(sizes && { average: Math.round(sum / calls) }),
  })
  return sorted(
    [...kinds].map(([kind, found]) => ({
      ...row(
        `group:${kind}`,
        kindName(kind),
        [...found.values()].reduce((a, b) => ({ sum: a.sum + b.sum, calls: a.calls + b.calls })),
      ),
      children: sorted([...found].map(([tool, total]) => row(tool, toolName(tool), total))),
    })),
  )
}
