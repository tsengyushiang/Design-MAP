import type { Interaction } from './types.ts'

/** A step in words, as the app says it and as the download writes it for developers. */

/** Keeps a piece of screen text short enough to sit in a list. */
export const shorten = (text: string, length = 30) => (text.length > length ? `${text.slice(0, length)}…` : text)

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

/** What a step asks to be done and what comes of it. `t` looks up the app's own words. */
export function stepWords(step: Interaction, t: (key: string, values?: Record<string, string>) => string) {
  const name = step.elementText
    ? t('screens.quoted', { text: shorten(step.elementText, 20) })
    : step.key || t(`element.${elementKind(step.elementTag ?? '')}`)
  // Chinese puts no space beside 「」.
  const action = t(`trigger.${step.trigger}`, { name, key: step.keyName ?? '' }).replace(/ ?(「.*」) ?/, '$1')
  // Which of the repeated items, unless the element's own words say it.
  const item = step.itemText || step.item
  return {
    action: item && !step.elementText?.includes(item) ? t('guide.ofItem', { action, item }) : action,
    expected:
      step.description || (step.type === 'navigate' ? t('guide.opens', { screen: step.toTitle ?? step.to }) : ''),
  }
}

/**
 * A letter for each step of a screen, which the overview's arrows, the frames on the screen and the
 * download share. Letters, since comments are numbered.
 */
export function stepCodes(steps: Interaction[], screen: string): Map<string, string> {
  const own = steps.filter((i) => i.from === screen).sort((a, b) => a.order - b.order)
  const letter = (n: number): string =>
    (n < 26 ? '' : letter(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26))
  return new Map(own.map((i, n) => [i.id, letter(n)]))
}
