import type { Locator } from '../../../shared/types.ts'

export type Mode = 'comment' | 'preview'

export interface Selection {
  at: Locator
  tag: string
  text: string
  screen: string
  /** Clicks that led there. */
  trail?: Locator[]
  /** Bring it into view: it was not chosen by clicking the preview. */
  scroll?: boolean
}

export const WIDTHS = {
  desktop: { width: '100%', viewport: '1440x900' },
  tablet: { width: '768px', viewport: '768x1024' },
  mobile: { width: '390px', viewport: '390x844' },
}

export const widthOf = (viewport: string) =>
  Object.values(WIDTHS).find((s) => s.viewport === viewport)?.width ?? WIDTHS.desktop.width

const KINDS: Record<string, 'button' | 'link' | 'heading' | 'input' | 'text' | 'image' | 'table'> = {
  button: 'button',
  a: 'link',
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  input: 'input',
  select: 'input',
  textarea: 'input',
  label: 'input',
  p: 'text',
  span: 'text',
  img: 'image',
  table: 'table',
  th: 'table',
  td: 'table',
}

/** A plain name for an HTML tag. */
export const elementKind = (tag: string) => KINDS[tag] ?? 'area'

/** Asks for a line of text. Returns undefined when cancelled or left empty. */
export const ask = (question: string, value: string) => window.prompt(question, value)?.trim() || undefined
