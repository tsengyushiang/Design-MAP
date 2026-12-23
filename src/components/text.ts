/** Keeps a piece of screen text short enough to sit in a list. */
export const shorten = (text: string, length = 30) => (text.length > length ? `${text.slice(0, length)}…` : text)
