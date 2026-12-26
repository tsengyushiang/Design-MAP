import type { Comment, Locator } from '../../../shared/types.ts'

/** Where a comment's element is. */
export const locatorOf = (c: Comment): Locator => ({
  id: c.elementId,
  item: c.item,
  key: c.key,
  selector: c.selector,
  text: c.elementText,
})

const place = (c: Comment) => JSON.stringify([c.elementId, c.item, c.key, c.selector])

/** One marker per element, listing the numbers of its unresolved comments. */
export function markers(comments: Comment[]) {
  const unresolved = comments.filter((c) => !c.implemented)
  return [...Map.groupBy(unresolved, place).values()].map((group) => ({
    at: locatorOf(group[0]),
    label: group.map((c) => c.id.slice(1)).join(', '),
    ids: group.map((c) => c.id),
  }))
}
