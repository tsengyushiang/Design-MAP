import { AppError } from './errors.ts'

export interface Edit {
  old: string
  new: string
}

/**
 * The text with its parts replaced, all or nothing: each old must be there exactly once, after
 * the edits before it. `file` names the text in what is refused.
 */
export function replaceExact(source: string, edits: Edit[], file: string): string {
  let content = source
  const windows = content.includes('\r\n')
  edits.forEach((edit, i) => {
    let { old, new: next } = edit
    // Agents write plain line ends, whatever the file uses.
    if (windows && !content.includes(old)) {
      old = old.replace(/\r?\n/g, '\r\n')
      next = next.replace(/\r?\n/g, '\r\n')
    }
    const at = content.indexOf(old)
    if (at < 0) throw new AppError('editNotFound', { n: i + 1, file })
    if (content.indexOf(old, at + 1) >= 0) throw new AppError('editNotOnce', { n: i + 1, file })
    content = content.slice(0, at) + next + content.slice(at + old.length)
  })
  return content
}
