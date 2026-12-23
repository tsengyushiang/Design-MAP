/**
 * Where the screens and arrows of the interaction map go. Screens stand in columns, by the number of
 * clicks it takes to reach them from the start. Every click has its own arrow, made of level and
 * upright pieces only: out of the clicked element, along the gap between columns, into the side of
 * the screen it leads to. No arrow runs across another screen.
 */
export const NODE = { width: 240, height: 190 }
const GAP = { x: 280, y: 56 }
/** Distance between the lines that pass below all screens. */
const LANE = 24
const MARGIN = 40
/** Room left free beside a screen before the first upright line. */
const CLEAR = 16
/** How far from the screen it leads to a label sits. */
const LABEL = 68
/** Starts closer together than this would draw one line on top of another. */
const APART = 8
export interface Link {
  id: string
  from: string
  to: string
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface Edge {
  id: string
  from: string
  to: string
  path: string
  /** Where the clicked element is, or the side of the screen when that is not known. */
  start: { x: number; y: number }
  label: { x: number; y: number }
}

export interface Layout {
  width: number
  height: number
  nodes: { id: string; x: number; y: number }[]
  edges: Edge[]
}

/** Every screen with its column. Screens nothing leads to start again in the first column. */
export function columns(screens: string[], links: Link[], start: string): Map<string, number> {
  const found = new Map<string, number>()
  for (const first of [start, ...screens]) {
    const queue: [string, number][] = [[first, 0]]
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [id, column] = next
      if (found.has(id) || !screens.includes(id)) continue
      found.set(id, column)
      queue.push(...links.filter((l) => l.from === id).map((l): [string, number] => [l.to, column + 1]))
    }
  }
  return found
}

type Side = 'left' | 'right'

/** `boxes` holds, by link id, where the clicked element is within its screen's node. */
export function layout(screens: string[], links: Link[], start: string, boxes = new Map<string, Box>()): Layout {
  const column = columns(screens, links, start)
  const stacks = Map.groupBy(column.keys(), (id) => column.get(id)!)
  // A screen stands beside the screen that leads to it, in the order of the clicked elements.
  const row = new Map<string, number>()
  const compare = (a: number[], b: number[]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
  for (const x of [...stacks.keys()].sort((a, b) => a - b)) {
    const source = (id: string) =>
      links
        .filter((l) => l.to === id && column.get(l.from) === x - 1)
        .map((l) => [row.get(l.from)!, boxes.get(l.id)?.y ?? 0, -(boxes.get(l.id)?.x ?? 0)])
        .sort(compare)[0]
    const placed = stacks.get(x)!.map((id) => ({ id, by: source(id) ?? [0, 0, 0] }))
    let free = 0
    for (const { id, by } of placed.sort((a, b) => compare(a.by, b.by))) {
      row.set(id, Math.max(free, by[0]))
      free = row.get(id)! + 1
    }
  }
  const rows = Math.max(0, ...row.values()) + 1
  const nodes = [...column].map(([id, x]) => ({
    id,
    x: MARGIN + x * (NODE.width + GAP.x),
    y: MARGIN + row.get(id)! * (NODE.height + GAP.y),
  }))
  const node = new Map(nodes.map((n) => [n.id, n]))
  const bottom = MARGIN + rows * (NODE.height + GAP.y) - GAP.y
  const last = Math.max(0, ...column.values())

  // Which sides each arrow leaves and enters by, and the gaps (numbered by the column on their left) it uses.
  const plans = links
    .filter((l) => l.from !== l.to && node.has(l.from) && node.has(l.to))
    .map((link) => {
      const [a, b] = [column.get(link.from)!, column.get(link.to)!]
      const exit: Side = b < a ? 'left' : 'right'
      const enter: Side = b > a ? 'left' : 'right'
      const first = exit === 'right' ? a : a - 1
      const second = enter === 'left' ? b - 1 : b
      const from = node.get(link.from)!
      const box = boxes.get(link.id)
      const begin = {
        x: from.x + (box ? box.x + (exit === 'right' ? box.width : 0) : exit === 'right' ? NODE.width : 0),
        y: from.y + (box ? box.y + box.height / 2 : NODE.height / 2),
      }
      return { link, exit, enter, first, second, begin }
    })
    .sort((a, b) => a.begin.y - b.begin.y || a.begin.x - b.begin.x)

  // Arrows that would start on the same line are moved apart.
  for (const group of Map.groupBy(plans, (p) => `${p.link.from} ${p.exit}`).values()) {
    for (let i = 1; i < group.length; i++) {
      group[i].begin.y = Math.max(group[i].begin.y, group[i - 1].begin.y + APART)
    }
  }

  // Where each arrow enters: spread over the side of the screen.
  const entry = new Map<string, number>()
  for (const group of Map.groupBy(plans, (p) => `${p.link.to} ${p.enter}`).values()) {
    group.forEach((p, i) => entry.set(p.link.id, node.get(p.link.to)!.y + (NODE.height * (i + 1)) / (group.length + 1)))
  }

  // Every upright piece gets a place of its own in its gap.
  const uses = plans.flatMap((p) => [...new Set([p.first, p.second])].map((gap) => ({ gap, id: p.link.id })))
  const upright = new Map<string, number>()
  for (const [gap, group] of Map.groupBy(uses, (u) => u.gap)) {
    const left = MARGIN + gap * (NODE.width + GAP.x) + NODE.width
    const room = (gap === last ? GAP.x / 2 : GAP.x) - 2 * CLEAR
    group.forEach((u, i) =>
      upright.set(`${u.id} ${gap}`, Math.round(left + CLEAR + (room * (i + 1)) / (group.length + 1))),
    )
  }

  let lanes = 0
  const edges = plans.map(({ link, enter, first, second, begin }) => {
    const to = node.get(link.to)!
    const side = enter === 'left' ? to.x : to.x + NODE.width
    const y = entry.get(link.id)!
    const x1 = upright.get(`${link.id} ${first}`)!
    // Screens further apart are joined below all the others.
    const around = first === second ? '' : ` V${bottom + ++lanes * LANE} H${upright.get(`${link.id} ${second}`)}`
    return {
      id: link.id,
      from: link.from,
      to: link.to,
      start: begin,
      path: `M${begin.x} ${begin.y} H${x1}${around} V${y} H${side}`,
      label: { x: side + (enter === 'left' ? -LABEL : LABEL), y },
    }
  })

  return {
    width: MARGIN * 2 + (last + 1) * (NODE.width + GAP.x) - GAP.x + GAP.x / 2,
    height: bottom + lanes * LANE + MARGIN,
    nodes,
    edges,
  }
}
