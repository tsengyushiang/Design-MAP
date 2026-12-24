import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { useActivity } from '../../api/useActivity.ts'
import { Dialog } from '../../components/Dialog.tsx'
import { Brief } from './Brief.tsx'
import { useCallText } from './callText.ts'
import { CommentCard } from './CommentCard.tsx'
import { PromptEntry } from './PromptEntry.tsx'

interface Props extends Pick<PageProps, 'state' | 'act'> {
  /** The comments of what the page is about: screens, or components. */
  comments: Comment[]
  /** Numbers of markers whose element is not on the screen shown. */
  missing: string[]
  screen: string
  selected?: string
  onShow: (comment: Comment) => void
  /** Shown first. */
  children?: ReactNode
}

const short = { dateStyle: 'short', timeStyle: 'short' } as const

/** What an agent is doing now and what is still to do. The brief and the past open in a window. */
export function Activity({ state, act, comments, missing, screen, selected, onShow, children }: Props) {
  const { t, i18n } = useTranslation()
  const { call, seconds, busy } = useActivity(state.prompts)
  const callText = useCallText(state.map.interactions)
  const [open, setOpen] = useState<'' | 'brief' | 'history'>('')
  const close = () => setOpen('')
  // The last task stays after the agent stops, so that what it did is not missed.
  const last = state.prompts.at(-1)
  const todo = comments.filter((c) => !c.implemented)

  const card = (c: Comment, show: (comment: Comment) => void) => (
    <CommentCard
      key={c.id}
      act={act}
      comment={c}
      selected={c.screen === screen && c.elementId === selected}
      missing={c.screen === screen && !c.implemented && missing.some((m) => m.split(', ').includes(c.id.slice(1)))}
      onShow={show}
    />
  )

  // One line of time, newest first: messages when they were sent, comments when they were done.
  const past = [
    ...state.prompts.map((record) => ({ time: record.time, record })),
    ...comments
      .filter((c) => c.implemented)
      .map((comment) => ({ time: comment.resolvedAt ?? comment.time ?? '', comment })),
  ].toSorted((a, b) => b.time.localeCompare(a.time))

  const ago = () => {
    if (!call) return ''
    if (seconds < 60) return t('live.seconds', { count: seconds })
    if (seconds < 3600) return t('live.minutes', { count: Math.floor(seconds / 60) })
    return new Date(call.time).toLocaleString(i18n.language, short)
  }

  return (
    <>
      <div className={busy ? 'live busy' : 'live'}>
        <span className="pulse" />
        <span className="doing" role="status">
          {call ? callText(call) : t('live.empty')}
        </span>
        <span className="muted when">{ago()}</span>
        {/* The brief belongs to a project. */}
        {state.path && (
          <button
            className="ghost"
            title={t('context.brief')}
            aria-label={t('context.brief')}
            onClick={() => setOpen('brief')}
          >
            📋
          </button>
        )}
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
            <PromptEntry key={last.id} record={last} steps={state.map.interactions} open />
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
          {!past.length && <p className="muted">{t('live.empty')}</p>}
          {past.map((entry) =>
            'record' in entry ? (
              <PromptEntry
                key={entry.record.id}
                record={entry.record}

                steps={state.map.interactions}
              />
            ) : (
              <div key={entry.comment.id} className="entry">
                <p className="muted">
                  {entry.time && new Date(entry.time).toLocaleString(i18n.language, short)} {t('live.resolved')}
                </p>
                {card(entry.comment, (comment) => {
                  close()
                  onShow(comment)
                })}
              </div>
            ),
          )}
        </Dialog>
      )}
    </>
  )
}
