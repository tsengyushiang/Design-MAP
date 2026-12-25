import { useTranslation } from 'react-i18next'
import { stepCodes, stepWords } from '../../../shared/steps.ts'
import type { Interaction } from '../../../shared/types.ts'

export { stepCodes }

/** What a step asks to be done, in words. */
export function useStepText() {
  const { t } = useTranslation()
  return (step: Interaction) => stepWords(step, (key, values) => String(t(key as 'guide.opens', values as never)))
}

/** What the preview is told to frame on a screen, and to say of each when pointed at. */
export function useStepMarks() {
  const words = useStepText()
  return (steps: Interaction[], screen: string) => {
    const codes = stepCodes(steps, screen)
    return steps
      .filter((i) => i.from === screen)
      .map((i) => ({
        at: { id: i.element, item: i.item, key: i.key, selector: i.selector },
        label: codes.get(i.id)!,
        tip: [`${codes.get(i.id)} ${words(i).expected || words(i).action}`, i.notes].filter(Boolean).join('\n'),
      }))
  }
}
