import { useState, type ReactNode } from 'react'

interface Props<T> {
  items: T[]
  /** The folders an item is in, from the top. None for one at the top. */
  folderOf: (item: T) => string[]
  keyOf: (item: T) => string
  children: (item: T) => ReactNode
  /** Remembers under this name which folders are folded. */
  store?: string
  /** Folders come in the order of their first items, not by name. */
  ordered?: boolean
  /** Shown beside the name of a folder, about everything in it. */
  mark?: (inside: T[]) => ReactNode
}

function folded(store: string | undefined): string[] {
  try {
    return JSON.parse((store && localStorage.getItem(`map:folded:${store}`)) || '[]')
  } catch {
    return []
  }
}

/** A list in folders that fold: what is in no folder first, then the folders. */
export function FolderTree<T>({ items, folderOf, keyOf, children, store, mark, ordered }: Props<T>) {
  const [closed, setClosed] = useState(() => folded(store))
  const fold = (folder: string, shut: boolean) => {
    if (shut === closed.includes(folder)) return
    const next = shut ? [...closed, folder] : closed.filter((f) => f !== folder)
    setClosed(next)
    if (store) localStorage.setItem(`map:folded:${store}`, JSON.stringify(next))
  }
  const level = (inside: T[], depth: number): ReactNode => {
    const here = inside.filter((item) => folderOf(item).length === depth)
    const found = [...new Set(inside.flatMap((item) => folderOf(item)[depth] ?? []))]
    const names = ordered ? found : found.toSorted((a, b) => a.localeCompare(b))
    return (
      <>
        {here.map((item) => (
          <div key={keyOf(item)}>{children(item)}</div>
        ))}
        {names.map((name) => {
          const within = inside.filter((item) => folderOf(item)[depth] === name)
          const folder = folderOf(within[0])
            .slice(0, depth + 1)
            .join('/')
          return (
            <details
              key={`folder:${name}`}
              className="folder"
              open={!closed.includes(folder)}
              onToggle={(e) => e.target === e.currentTarget && fold(folder, !e.currentTarget.open)}
            >
              <summary>
                {name}
                {mark?.(within)}
              </summary>
              {level(within, depth + 1)}
            </details>
          )
        })}
      </>
    )
  }
  return level(items, 0)
}
