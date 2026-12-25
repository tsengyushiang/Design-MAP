import type { ReactNode } from 'react'

interface Props<T> {
  items: T[]
  /** The folders an item is in, from the top. None for one at the top. */
  folderOf: (item: T) => string[]
  keyOf: (item: T) => string
  children: (item: T) => ReactNode
}

/** A list in folders that fold: what is in no folder first, then the folders by name. */
export function FolderTree<T>({ items, folderOf, keyOf, children }: Props<T>) {
  const level = (inside: T[], depth: number): ReactNode => {
    const here = inside.filter((item) => folderOf(item).length === depth)
    const names = [...new Set(inside.flatMap((item) => folderOf(item)[depth] ?? []))].toSorted((a, b) =>
      a.localeCompare(b),
    )
    return (
      <>
        {here.map((item) => (
          <div key={keyOf(item)}>{children(item)}</div>
        ))}
        {names.map((name) => (
          <details key={`folder:${name}`} className="folder" open>
            <summary>{name}</summary>
            {level(
              inside.filter((item) => folderOf(item)[depth] === name),
              depth + 1,
            )}
          </details>
        ))}
      </>
    )
  }
  return level(items, 0)
}
