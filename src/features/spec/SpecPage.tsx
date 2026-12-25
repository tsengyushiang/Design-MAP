import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { FolderTree } from '../../components/FolderTree.tsx'
import type { PreviewMessage } from '../../components/Preview.tsx'
import { Activity } from '../screens/Activity.tsx'
import { Composer } from '../screens/Composer.tsx'
import { HandOff } from '../screens/HandOff.tsx'
import { Stage } from '../screens/Stage.tsx'
import { useMarking } from '../screens/useMarking.ts'

/** The specification of the project: agents write it, people read it and comment on it. */
export function SpecPage({ state, act, revision }: PageProps) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  const [asked, setAsked] = useState('')
  const [missing, setMissing] = useState<string[]>([])
  /** A link led out of the specification, to a screen. */
  const [away, setAway] = useState(false)
  const [visit, setVisit] = useState(0)
  const file = state.spec.some((s) => s.file === asked) ? asked : (state.spec[0]?.file ?? '')
  const marking = useMarking({ draftKey: `${state.path}\0spec`, place: file, revision, off: away })

  if (!file) return <main className="page">{t('spec.empty')}</main>

  const comments = state.comments.filter((c) => c.screen.startsWith('spec/'))
  const waiting = (page: string) => comments.filter((c) => c.screen === page && !c.implemented).length

  const go = (page: string) => {
    setAway(false)
    if (page === file) return
    setAsked(page)
    marking.setSelected(null)
    marking.thaw()
  }

  const onMessage = (message: PreviewMessage) => {
    marking.onMessage(message)
    if (message.type === 'located') setMissing(message.missing)
    if (message.type !== 'ready') return
    // A link inside a page leads to another: the list follows. A screen it links to is just shown.
    if (state.spec.some((s) => s.file === message.page)) go(message.page)
    else setAway(true)
  }

  const open = (page: string) => {
    // The frame is made anew to lead back from a screen.
    if (away) setVisit((n) => n + 1)
    go(page)
  }

  const addComment = async () => {
    if ((await act('add_comment', marking.input())) === undefined) return
    marking.done()
    notify(t('notice.commentAdded'))
  }

  const showComment = (c: Comment) => {
    open(c.screen)
    marking.show(c, c.screen)
  }

  return (
    <main className="screens spec">
      <nav>
        {/* The folders of spec/ are the levels of the list. */}
        <FolderTree items={state.spec} folderOf={(s) => s.file.split('/').slice(1, -1)} keyOf={(s) => s.file}>
          {(s) => (
            <button
              className="ghost"
              aria-current={s.file === file ? 'true' : undefined}
              title={s.file}
              onClick={() => open(s.file)}
            >
              <span>{s.title}</span>
              {s.planned && <span className="chip">{t('spec.planned')}</span>}
              {waiting(s.file) > 0 && (
                <span className="badge" title={t('screens.unresolvedCount', { count: waiting(s.file) })}>
                  {waiting(s.file)}
                </span>
              )}
            </button>
          )}
        </FolderTree>
      </nav>
      <Stage
        key={visit}
        {...marking.stage}
        path={file}
        revision={revision + marking.reload}
        config={marking.config(away ? [] : comments.filter((c) => c.screen === file))}
        viewOnly={away}
        onMessage={onMessage}
      />
      <aside>
        <Activity
          state={state}
          act={act}
          comments={comments}
          missing={missing}
          screen={file}
          selected={marking.selected?.at.id}
          onShow={showComment}
        />
        {!away && (
          <div className="dock">
            <Composer
              {...marking.composer}
              selected={marking.selected}
              page
              onClear={() => marking.setSelected(null)}
              onSubmit={() => void addComment()}
            />
          </div>
        )}
        <HandOff act={act} comments={state.comments} project={state.name} />
      </aside>
    </main>
  )
}
