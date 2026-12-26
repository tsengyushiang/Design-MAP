import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment, PromptRecord } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { useActivity } from '../../api/useActivity.ts'
import { about } from '../../api/useProject.ts'
import { Dialog } from '../../components/Dialog.tsx'
import { Icon } from '../../components/Icon.tsx'
import { useCallText } from './callText.ts'
import { CommentCard } from './CommentCard.tsx'
import { PromptEntry } from './PromptEntry.tsx'

export interface LiveProps extends Pick<PageProps, 'state' | 'act'> {
  /** The comments of what the page is about: screens, or components. */
  comments: Comment[]
  screen?: string
  selected?: string
  onShow: (comment: Comment) => void
  /** On the design system: its own activity, not that of the project. */
  shared?: boolean
  /** A button at the end of the line. */
  end?: ReactNode
}

const short = { dateStyle: 'short', timeStyle: 'short' } as const
/** The line about the last call is narrow: no year there. */
const noYear = { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' } as const

/** The last thing an agent did, in one line, with the way to the past, which opens in a window. */
export function LiveLine({ state, act, comments, screen, selected, onShow, shared, end }: LiveProps) {
  const { t, i18n } = useTranslation()
  const { call, failed, done, seconds, busy, waiting } = useActivity(
    shared ? state.systemPrompts : state.prompts,
    shared ? state.systemFailure : state.failure,
  )
  const callText = useCallText(state.map.interactions)
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  // The state holds the calls of the latest messages only.
  const [full, setFull] = useState<PromptRecord[]>()
  const prompts = shared ? state.systemPrompts : state.prompts
  const newest = prompts.at(-1)?.calls.at(-1)?.time
  useEffect(() => {
    if (!open) return
    void fetch(shared ? '/api/history?system' : '/api/history', { headers: about() })
      .then((res) => (res.ok ? res.json() : undefined))
      .then(setFull)
  }, [open, newest, state.path, shared])

  // One line of time, newest first: messages when they were sent, comments when they were done.
  const past = [
    ...(full ?? prompts).map((record) => ({ time: record.time, record })),
    ...comments
      .filter((c) => c.implemented)
      .map((comment) => ({ time: comment.resolvedAt ?? comment.time ?? '', comment })),
  ].toSorted((a, b) => b.time.localeCompare(a.time))

  const text = done ? t('live.done') : call ? callText(call) : t('live.empty')
  const doing = failed ? t('live.failed', { what: text }) : text
  // A file is named without its folders here: the line is short. The whole text is its tooltip.
  const file = !done && call?.target?.includes('/') ? call.target : undefined
  const brief = file ? doing.replace(file, file.slice(file.lastIndexOf('/') + 1)) : doing

  const ago = () => {
    if (!call) return ''
    if (seconds < 60) return t('live.seconds', { count: seconds })
    if (seconds < 3600) return t('live.minutes', { count: Math.floor(seconds / 60) })
    return new Date(call.time).toLocaleString(i18n.language, noYear)
  }

  return (
    <>
      <div
        className={['live', busy && 'busy', waiting && 'waiting', done && 'done', failed && 'failed']
          .filter(Boolean)
          .join(' ')}
      >
        <span className="pulse" />
        <span className="doing" role="status" title={doing}>
          {brief}
        </span>
        <span className="muted when">{ago()}</span>
        <button
          className="ghost icon"
          title={t('live.history')}
          aria-label={t('live.history')}
          onClick={() => setOpen(true)}
        >
          <Icon name="clock" />
        </button>
        {end}
        {failed && (
          <p className="why" title={failed.error}>
            {failed.error}
          </p>
        )}
      </div>
      {open && (
        <Dialog title={t('live.history')} onClose={close}>
          {!past.length && <p className="muted">{t('live.empty')}</p>}
          {past.map((entry) =>
            'record' in entry ? (
              <PromptEntry key={entry.record.id} record={entry.record} state={state} />
            ) : (
              <div key={entry.comment.id} className="entry">
                <p className="muted">
                  {entry.time && new Date(entry.time).toLocaleString(i18n.language, short)} {t('live.resolved')}
                </p>
                <CommentCard
                  state={state}
                  page={screen}
                  act={act}
                  comment={entry.comment}
                  selected={entry.comment.screen === screen && entry.comment.elementId === selected}
                  onShow={(comment) => {
                    close()
                    onShow(comment)
                  }}
                />
              </div>
            ),
          )}
        </Dialog>
      )}
    </>
  )
}
