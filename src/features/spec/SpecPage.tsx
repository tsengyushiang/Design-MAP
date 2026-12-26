import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { FolderTree } from '../../components/FolderTree.tsx'
import type { PreviewMessage } from '../../components/Preview.tsx'
import { usePageRevision } from '../../components/usePageRevision.ts'
import { ChangedCount, ChangedMark } from '../screens/ChangedMark.tsx'
import { Commenting } from '../screens/Commenting.tsx'
import { Stage } from '../screens/Stage.tsx'
import { useChanged } from '../screens/useChanged.ts'
import { useMarking } from '../screens/useMarking.ts'
import { featurePath } from '../shell/screenLink.ts'

/** The specification of the project: agents write it, people read it and comment on it. */
export function SpecPage({ state, act }: PageProps) {
  const { t } = useTranslation()
  const [asked, setAsked] = useState('')
  const [missing, setMissing] = useState<string[]>([])
  /** The screen a link led to, out of the specification. */
  const [away, setAway] = useState('')
  const [visit, setVisit] = useState(0)
  const file = state.spec.some((s) => s.file === asked) ? asked : (state.spec[0]?.file ?? '')
  const revision = usePageRevision(away ? featurePath(away) : file, state.pageRevisions)
  const marking = useMarking({ draftKey: `${state.path}\0spec`, place: file, revision, off: !!away })

  const changed = useChanged(state.path, state.changed, away ? '' : file)

  if (!file) return <main className="page">{t('spec.empty')}</main>

  const comments = state.comments.filter((c) => c.screen.startsWith('spec/'))
  const waiting = (page: string) => comments.filter((c) => c.screen === page && !c.implemented).length

  const go = (page: string) => {
    setAway('')
    if (page === file) return
    setAsked(page)
    marking.thaw()
  }

  const onMessage = (message: PreviewMessage) => {
    marking.onMessage(message)
    if (message.type === 'located') setMissing(message.missing)
    if (message.type !== 'ready') return
    // A link inside a page leads to another: the list follows. A screen it links to is just shown.
    if (state.spec.some((s) => s.file === message.page)) go(message.page)
    else setAway(message.screen)
  }

  const open = (page: string) => {
    // The frame is made anew to lead back from a screen.
    if (away) setVisit((n) => n + 1)
    go(page)
  }

  // Typed about another page, a comment goes there.
  const elsewhere = (on: string) => {
    const from = state.spec.find((s) => s.file === on)
    return from && { title: from.title, input: { screen: from.file, state: undefined, frozen: undefined } }
  }

  const showComment = (c: Comment) => {
    open(c.screen)
    marking.show(c, c.screen)
  }

  return (
    <main className="screens spec">
      <nav>
        {/* The folders of spec/ are the levels of the list. */}
        <FolderTree
          store={`${state.name}:spec`}
          mark={(inside) => <ChangedCount count={inside.filter((s) => changed(s.file)).length} />}
          items={state.spec}
          folderOf={(s) => s.file.split('/').slice(1, -1)}
          keyOf={(s) => s.file}
        >
          {(s) => (
            <button
              className="ghost"
              aria-current={s.file === file ? 'true' : undefined}
              title={s.file}
              onClick={() => open(s.file)}
            >
              <span>{s.title}</span>
              {changed(s.file) && <ChangedMark />}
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
        revision={revision}
        reload={marking.reload}
        config={marking.config(away ? [] : comments.filter((c) => c.screen === file))}
        viewOnly={!!away}
        onCompose={marking.compose}
        onMessage={onMessage}
      />
      <Commenting
        marking={marking}
        state={state}
        act={act}
        comments={comments}
        handOff={state.comments}
        missing={missing}
        screen={file}
        onShow={showComment}
        elsewhere={elsewhere}
        input={(input) => input}
        page
      />
    </main>
  )
}
