import { useTranslation } from 'react-i18next'
import type { Interaction, ToolCall } from '../../../shared/types.ts'
import { useStepText } from './stepText.ts'

/** A tool call in words. A step is named by what it asks to be done, never by its ID. */
export function useCallText(steps: Interaction[]) {
  const { t } = useTranslation()
  const words = useStepText()
  return (call: ToolCall) => {
    const step = call.tool.endsWith('_interaction') ? steps.find((s) => s.id === call.target) : undefined
    // A step removed since then is still known by what was noted when it was changed.
    const what = step ? `${step.from}：${words(step).action}` : (call.label ?? call.target ?? '')
    const layout = call.layout ? ` (${t('stats.layout')})` : ''
    return `${t(call.more ? 'context.partDone' : (`context.tool.${call.tool}` as 'context.tool.update_file'), call.tool)} ${what}${layout}`
  }
}
