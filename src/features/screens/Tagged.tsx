import type { CommentRef } from '../../../shared/types.ts'
import { tagsIn } from './placeholders.ts'

interface Props {
  text: string
  refs?: CommentRef[]
  /** Keeps the brackets, unseen: the tags take the same room as the text in the box over them. */
  spaced?: boolean
}

/** A comment's text, with each place it points at shown as a tag. */
export function Tagged({ text, refs = [], spaced }: Props) {
  let from = 0
  return (
    <>
      {tagsIn(text, refs).map((tag) => {
        const before = text.slice(from, tag.from)
        from = tag.to
        const label = text.slice(tag.from + 1, tag.to - 1)
        return (
          <span key={tag.from}>
            {before}
            <span className={spaced ? 'ref-tag spaced' : 'ref-tag'}>
              {spaced ? (
                <>
                  <i>[</i>
                  {label}
                  <i>]</i>
                </>
              ) : (
                label
              )}
            </span>
          </span>
        )
      })}
      {text.slice(from)}
    </>
  )
}
