import type { Comment } from '../../../shared/types.ts'

/** One marker per element, listing the numbers of its unresolved comments. */
export function markers(comments: Comment[]) {
  const unresolved = comments.filter((c) => c.status !== 'resolved')
  return [...Map.groupBy(unresolved, (c) => c.elementId)].map(([id, group]) => ({
    id,
    label: group.map((c) => c.id.slice(1)).join(', '),
  }))
}
