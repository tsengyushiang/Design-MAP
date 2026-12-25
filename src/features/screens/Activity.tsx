import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useActivity } from '../../api/useActivity.ts'
import { CommentCard } from './CommentCard.tsx'
import { LiveLine, type LiveProps } from './LiveLine.tsx'
import { PromptEntry } from './PromptEntry.tsx'

interface Props extends LiveProps {
  /** Numbers of markers whose element is not on the screen shown. */
  missing: string[]
  screen: string
  /** Shown first. */
  children?: ReactNode
}

/** What an agent is doing now and what is still to do. */
export function Activity({ missing, children, ...live }: Props) {
  const { state, act, comments, screen, selected, onShow, shared } = live
  const { t } = useTranslation()
  const prompts = shared ? state.systemPrompts : state.prompts
  const { done, seconds, busy, waiting } = useActivity(prompts, shared ? state.systemFailure : state.failure)
  // The last task stays after the agent stops, so that what it did is not missed.
  const last = prompts.at(-1)
  // What an agent has comes before what still waits for one. Done ones are in the history.
  const todo = comments
    .filter((c) => !c.implemented)
    .toSorted(
      (a, b) => Number(a.status === 'open') - Number(b.status === 'open') || (b.time ?? '').localeCompare(a.time ?? ''),
    )

  const status = () => {
    if (busy) return t('live.working')
    if (waiting) return t('live.waiting', { count: seconds })
    if (seconds < 3600) return t('live.quiet', { count: Math.floor(seconds / 60) })
    return t('live.quietHours', { count: Math.floor(seconds / 3600) })
  }

  const task = last ? (
    <>
      {/* A finished one says so itself, with what was done. */}
      {!done && <p className="muted task-label">{status()}</p>}
      <PromptEntry key={last.id} record={last} state={state} />
    </>
  ) : (
    <p className="muted">{t('live.idle')}</p>
  )

  return (
    <>
      <LiveLine {...live} />
      <div className="aside-body">
        {children}
        {task}
        {todo.map((c) => (
          <CommentCard
            state={state}
            page={screen}
            key={c.id}
            act={act}
            comment={c}
            selected={c.screen === screen && c.elementId === selected}
            missing={c.screen === screen && missing.some((m) => m.split(', ').includes(c.id.slice(1)))}
            onShow={onShow}
          />
        ))}
      </div>
    </>
  )
}
