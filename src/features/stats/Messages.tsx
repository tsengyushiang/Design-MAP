import { useTranslation } from 'react-i18next'
import type { ActivityCall, Interaction, PromptRecord } from '../../../shared/types.ts'
import { PromptEntry } from '../screens/PromptEntry.tsx'
import type { Message } from './buckets.ts'

interface Props {
  messages: Message[]
  /** Every call of the project: a message is shown with all it led to, not only what was picked. */
  calls: ActivityCall[]
  steps: Interaction[]
  /** What they are listed for: a bar picked in a chart, or the chosen time. */
  title: string
  /** Lets a picked bar go. */
  onClear?: () => void
}

/** Which messages led to what a chart shows, the newest first. */
export function Messages({ messages, calls, steps, title, onClear }: Props) {
  const { t } = useTranslation()
  const record = (m: Message): PromptRecord => {
    const made = calls.filter((c) => c.message === m.id)
    return {
      id: m.id,
      time: made[0]?.time ?? m.time,
      prompt: m.prompt,
      replyingTo: m.replyingTo,
      calls: made,
      files: [...new Set(made.flatMap((c) => c.files))].sort(),
    }
  }
  return (
    <aside className="stats-messages chart-card" aria-live="polite">
      <div className="row">
        <b>{title}</b>
        {onClear && (
          <button className="ghost" aria-label={t('screens.clear')} onClick={onClear}>
            ✕
          </button>
        )}
      </div>
      {messages.map((m) => (
        <PromptEntry key={m.id} record={record(m)} steps={steps} />
      ))}
    </aside>
  )
}
