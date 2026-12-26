/**
 * What measuring a layout can tell. Agents get these English sentences; the app translates the
 * same ones.
 */
export const LAYOUT_TEXT = {
  narrowField:
    'field {{field}} is {{width}}px wide, narrower than button {{button}} ({{other}}px) in the same container',
  barsOverlap: 'bars {{upper}} and {{lower}} overlap by {{px}}px',
  barsGap: 'gap of {{px}}px between bars {{upper}} and {{lower}}',
  hiddenBehind: '{{element}} has {{px}}px hidden behind bar {{bar}}, even scrolled to the end',
  moreHidden: '{{count}} more elements hidden behind bar {{bar}}',
  buttonsOverlap: 'buttons {{a}} and {{b}} overlap by {{px}}px',
  buttonsNoSpace: 'buttons {{a}} and {{b}} have 0px between them',
  newestBelow:
    'after sending {{count}} entries with {{form}}, the newest is not visible: it is {{px}}px below the screen',
  newestAbove: 'after sending {{count}} entries with {{form}}, the newest is not visible: it is above the screen',
  newestBehind: 'after sending {{count}} entries with {{form}}, the newest is not visible: it is behind {{element}}',
  sentScrolls: 'with a long address sent: {{box}} scrolls sideways by {{px}}px',
  typedScrolls: 'with long text typed: {{box}} scrolls sideways by {{px}}px',
  rowsScroll: 'with {{length}} characters and no space in rows like {{row}}: {{box}} scrolls sideways by {{px}}px',
  /** Added to one of the above, to name what makes a box that wide. */
  from: ', from {{element}}',
  /** A shared part elsewhere than on most screens. */
  apart: '{{kind}} is at {{where}} on {{screens}}, but at {{usual}} on {{count}} other screens',
  thePage: 'the page',
}

export type LayoutCode = Exclude<keyof typeof LAYOUT_TEXT, 'from' | 'thePage'>

export interface Finding {
  code: LayoutCode
  /** An empty `box` is the page itself. */
  params: Record<string, string | number>
  from?: string
}

export function findingText({ code, params, from }: Finding): string {
  const fill = (text: string, values: Finding['params']) =>
    text.replace(/\{\{(\w+)\}\}/g, (_all, key: string) =>
      String(key === 'box' && !values[key] ? LAYOUT_TEXT.thePage : values[key]),
    )
  return fill(LAYOUT_TEXT[code], params) + (from ? fill(LAYOUT_TEXT.from, { element: from }) : '')
}
