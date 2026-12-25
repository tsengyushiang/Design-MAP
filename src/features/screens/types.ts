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

export { elementKind } from '../../../shared/steps.ts'
