import { useTranslation } from 'react-i18next'
import { useCallText } from './callText.ts'
import { useItemsText } from '../components/Behind.tsx'
import { Folded } from '../../components/Folded.tsx'
import { Tagged } from './Tagged.tsx'
import { pageNames, systemNames, type PageName } from './pageNames.ts'
import { finished, partsOf } from '../../../shared/parts.ts'
import type { PromptRecord, State, ToolCall } from '../../../shared/types.ts'

interface Props {
  record: PromptRecord
  /** To name the pages that changed, and the steps calls were about. */
  state: Pick<State, 'map' | 'spec' | 'renames' | 'comments' | 'componentComments' | 'projectComponentComments'>
}

/** One message typed to an agent, and what came of it. */
export function PromptEntry({ record, state }: Props) {
  const { t, i18n } = useTranslation()
  const callText = useCallText(state.map.interactions)
  const itemsText = useItemsText()

  // Kept when more calls follow it, as to fix a warning.
  const summary = record.calls.findLast(finished)?.label
  // The comments this message carried out, so that nobody has to look for them.
  const ids = new Set(record.calls.flatMap((c) => c.comments ?? []))
  const handled = [...state.comments, ...state.componentComments, ...state.projectComponentComments].filter(
    (c) => c.implemented && ids.has(c.id),
  )

  // People know pages by their titles. File names are folded away, for developers.
  const pages = pageNames(record.files, state.map.screens, state.spec, state.renames)
  const list = (names: PageName[]) =>
    names.map((p) => (p.removed ? t('live.removed', { name: p.name }) : p.name)).join(t('live.separator'))
  const shared = [...new Set(record.calls.flatMap((c) => c.system ?? []))].sort()
  const system = systemNames(shared)
  const ofSystem = [
    system.components.length && t('live.components', { names: system.components.join(t('live.separator')) }),
    system.tokens && t('live.tokens'),
    system.terms && t('live.terms'),
    system.styles && t('live.styles'),
    system.fonts && t('live.fonts'),
  ].filter(Boolean)
  // Kept with the sync, as the line about what is not synced yet goes with it.
  const synced = itemsText(record.calls.flatMap((c) => c.synced ?? []))
  const files = [...record.files, ...shared.map((file) => `~system/${file}`)]
  const changed = [
    ofSystem.length && ofSystem.join(t('live.separator')),
    pages.screens.length && list(pages.screens),
    pages.spec.length && t('live.specPages', { names: list(pages.spec) }),
  ].filter(Boolean)

  // Newest first, as everything in the history.
  const callLines = (calls: ToolCall[]) =>
    calls.toReversed().map((call, i) =>
      call.error ? (
        <div key={i} className="call-failed">
          {t('live.failed', { what: callText(call) })}
          <div>{call.error}</div>
        </div>
      ) : (
        <div key={i}>{callText(call)}</div>
      ),
    )
  // Only a message reported in parts is told in parts.
  const parts = record.calls.some((c) => c.more) ? partsOf(record.calls) : []
  const partPages = (calls: ToolCall[]) => {
    const made = pageNames(
      calls.flatMap((c) => c.files ?? []),
      state.map.screens,
      state.spec,
      state.renames,
    )
    return [
      made.screens.length && list(made.screens),
      made.spec.length && t('live.specPages', { names: list(made.spec) }),
    ]
      .filter(Boolean)
      .join(t('live.groups'))
  }

  return (
    <article className="entry said">
      <p className="muted when">
        {new Date(record.time).toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' })}
      </p>
      {record.replyingTo && <p className="asked">{record.replyingTo}</p>}
      <div className="request">
        <Folded text={record.prompt} />
      </div>
      {summary && <p>{t('live.doneSummary', { summary })}</p>}
      {handled.map((c) => (
        <p key={c.id} className="handled" title={c.comment}>
          <span className="chip implemented">{t('status.implemented')}</span> <Tagged text={c.comment} refs={c.refs} />
        </p>
      ))}
      {synced && <p>{t('live.synced', { changes: synced })}</p>}
      {/* A sync that changed no page has said what it brought. */}
      {files.length > 0 && (changed.length > 0 || !synced) && (
        <p>{t('live.changedPages', { names: changed.join(t('live.groups')) || t('live.shared') })}</p>
      )}
      {parts.toReversed().map((part, i) => {
        const pages = partPages(part.calls)
        return (
          <details key={parts.length - i} className="part">
            <summary>{part.summary ?? t('live.unreported')}</summary>
            <div className="muted">
              {pages && <p>{t('live.changedPages', { names: pages })}</p>}
              {callLines(part.calls)}
            </div>
          </details>
        )
      })}
      {/* A message none of whose calls succeeded has nothing to unfold. */}
      {record.calls.length > 0 && (
        <details className="muted">
          <summary>
            {files.length ? t('live.files', { count: files.length }) : t('context.nothing')}
            {' · '}
            {t('context.calls', { count: record.calls.length })}
          </summary>
          {files.map((file) => (
            <div key={file} className="file">
              {file}
            </div>
          ))}
          {parts.length === 0 && (
            <>
              <hr />
              {callLines(record.calls)}
            </>
          )}
        </details>
      )}
    </article>
  )
}
