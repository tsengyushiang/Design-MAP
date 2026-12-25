import { useState } from 'react'
import type { Node } from './tree.ts'

interface Props {
  title: string
  nodes: Node[]
  /** The row picked, which the others fade behind. */
  selected?: string
  onSelect: (node: Node) => void
}

/** Counts in a tree: each row with a bar and its number, a branch adding up what is under it. */
export function TreeChart({ title, nodes, selected, onSelect }: Props) {
  const [closed, setClosed] = useState<string[]>([])
  const most = Math.max(1, ...nodes.map((n) => n.count))

  const rows = (list: Node[], depth: number) =>
    list.map((node) => {
      const open = !closed.includes(node.key)
      return (
        <li key={node.key}>
          <div className={selected && node.key !== selected ? 'tree-row faded' : 'tree-row'}>
            <span className="tree-name" style={{ paddingLeft: depth * 16 }}>
              {node.children ? (
                <button
                  className="ghost twist"
                  aria-expanded={open}
                  aria-label={node.name}
                  onClick={() => setClosed(open ? [...closed, node.key] : closed.filter((k) => k !== node.key))}
                >
                  {open ? '▾' : '▸'}
                </button>
              ) : (
                <span className="twist" />
              )}
              <button className="ghost" aria-pressed={node.key === selected} onClick={() => onSelect(node)}>
                {node.name}
              </button>
            </span>
            <span className="tree-bar">
              <span style={{ width: `${(node.count / most) * 100}%` }} />
            </span>
            <span className="tree-count">{node.count}</span>
          </div>
          {node.children && open && <ul>{rows(node.children, depth + 1)}</ul>}
        </li>
      )
    })

  return (
    <figure className="chart-card">
      <figcaption>{title}</figcaption>
      <ul className="count-tree">{rows(nodes, 0)}</ul>
    </figure>
  )
}
