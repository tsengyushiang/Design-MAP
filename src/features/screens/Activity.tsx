import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { useActivity } from '../../api/useActivity.ts'
import { Dialog } from '../../components/Dialog.tsx'
import { Brief } from './Brief.tsx'
import { CommentCard } from './CommentCard.tsx'
import { PromptEntry } from './PromptEntry.tsx'

interface Props extends Pick<PageProps, 'state' | 'act'> {
  /** Numbers of markers whose element is not on the screen shown. */
  missing: string[]
  screen: string
  selected?: string
  onShow: (comment: Comment) => void
  /** Shown first. */
  children?: ReactNode
}

/** What an agent is doing now and what is still to do. The brief and the past open in a window. */
export function Activity({ state, act, missing, screen, selected, onShow, children }: Props) {
  const { t, i18n } = useTranslation()
  const { call, seconds, busy } = useActivity(state.prompts)
  const [open, setOpen] = useState<'' | 'brief' | 'history'>('')
  const close = () => setOpen('')
  // The last task stays after the agent stops, so that what it did is not missed.
  const last = state.prompts.at(-1)
  const given = state.comments.filter((c) => c.status !== 'draft')
  const todo = given.filter((c) => c.status !== 'resolved')

  const card = (c: Comment, show: (comment: Comment) => void) => (
    <CommentCard
      key={c.id}
      act={act}
      comment={c}
      selected={c.screen === screen && c.elementId === selected}
      missing={
        c.screen === screen && c.status !== 'resolved' && missing.some((m) => m.split(', ').includes(c.id.slice(1)))
      }
      onShow={show}
    />
  )

  const ago = () => {
    if (!call) return ''
    if (seconds < 60) return t('live.seconds', { count: seconds })
    if (seconds < 3600) return t('live.minutes', { count: Math.floor(seconds / 60) })
    return new Date(call.time).toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' })
  }

  return (
    <>
      <div className={busy ? 'live busy' : 'live'}>
        <span className="pulse" />
        <span className="doing" role="status">
          {call
            ? `${t(`context.tool.${call.tool}` as 'context.tool.update_file', call.tool)} ${call.target ?? ''}`
            : t('live.empty')}
        </span>
        <span className="muted when">{ago()}</span>
        <button
          className="ghost"
          title={t('context.brief')}
          aria-label={t('context.brief')}
          onClick={() => setOpen('brief')}
        >
          📋
        </button>
        <button
          className="ghost"
          title={t('live.history')}
          aria-label={t('live.history')}
          onClick={() => setOpen('history')}
        >
          🕘
        </button>
      </div>
      <div className="aside-body">
        {children}
        {last ? (
          <>
            <p className="muted task-label">{t(busy ? 'live.working' : 'live.done')}</p>
            <PromptEntry key={last.id} record={last} rounds={state.rounds} open />
          </>
        ) : (
          <p className="muted">{t('live.idle')}</p>
        )}
        {todo.map((c) => card(c, onShow))}
      </div>
      {open === 'brief' && (
        <Dialog title={t('context.brief')} onClose={close}>
          <Brief state={state} act={act} />
        </Dialog>
      )}
      {open === 'history' && (
        <Dialog title={t('live.history')} onClose={close}>
          {!state.prompts.length && !given.length && <p className="muted">{t('live.empty')}</p>}
          {/* The newest first. */}
          {state.prompts.toReversed().map((record) => (
            <PromptEntry key={record.id} record={record} rounds={state.rounds} onLeave={close} />
          ))}
          {given
            .filter((c) => c.status === 'resolved')
            .toReversed()
            .map((c) =>
              card(c, (comment) => {
                close()
                onShow(comment)
              }),
            )}
        </Dialog>
      )}
    </>
  )
}
