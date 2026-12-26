import type { Box, Locator, Point } from '../../../shared/types.ts'

export type Mode = 'comment' | 'preview'

export interface Selection {
  at: Locator
  tag: string
  text: string
  screen: string
  /** Clicks that led there. */
  trail?: Locator[]
}

/** An element of the preview the comment window sits beside. */
export interface Anchor {
  at: Locator
  screen: string
  /** Where on it the click was. */
  point?: Point
  rect?: Box | null
}

/** Comments opened from a number on the page, or with "show". */
export interface Reading {
  ids: string[]
  at: Locator
  screen: string
  /** The states the comment was made in. */
  state?: string
  /** Bring it into view: it was not clicked in the preview. */
  scroll?: boolean
}

export const WIDTHS = {
  desktop: { width: '100%', viewport: '1440x900' },
  tablet: { width: '768px', viewport: '768x1024' },
  mobile: { width: '390px', viewport: '390x844' },
}

export const widthOf = (viewport: string) =>
  Object.values(WIDTHS).find((s) => s.viewport === viewport)?.width ?? WIDTHS.desktop.width

export { elementKind } from '../../../shared/steps.ts'
