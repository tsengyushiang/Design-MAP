import { useTranslation } from 'react-i18next'
import type { Interaction } from '../../../shared/types.ts'
import { shorten } from '../../components/text.ts'
import { elementKind } from './types.ts'

/** What a step asks to be done, in words. */
export function useStepText() {
  const { t } = useTranslation()
  return (step: Interaction) => {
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
}

/** What the preview is told to frame on a screen, and to say of each when pointed at. */
export function useStepMarks() {
  const words = useStepText()
  return (steps: Interaction[], screen: string) =>
    steps
      .filter((i) => i.from === screen)
      .map((i) => ({
        at: { id: i.element, item: i.item, key: i.key, selector: i.selector },
        tip: [words(i).expected || words(i).action, i.notes].filter(Boolean).join('\n'),
      }))
}
