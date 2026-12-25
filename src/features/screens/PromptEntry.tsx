import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCallText } from './callText.ts'
import { useItemsText } from '../components/Behind.tsx'
import { pageNames, systemNames, type PageName } from './pageNames.ts'
import type { PromptRecord, State } from '../../../shared/types.ts'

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
  const [whole, setWhole] = useState(false)
  // A long message, such as pasted requests, would push everything under it out of sight.
  const long = record.prompt.length > 160 || record.prompt.split('\n').length > 4

  // Kept when more calls follow it, as to fix a warning.
  const summary = record.calls.findLast((c) => c.tool === 'report_done')?.label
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

  return (
    <article className="entry said">
      <p className="muted when">
        {new Date(record.time).toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' })}
      </p>
      {record.replyingTo && <p className="asked">{record.replyingTo}</p>}
      <div className="request">
        <p className={long && !whole ? 'folded' : undefined}>{record.prompt}</p>
        {long && (
          <button className="more" aria-expanded={whole} onClick={() => setWhole(!whole)}>
            {t(whole ? 'live.less' : 'live.more')}
          </button>
        )}
      </div>
      {summary && <p>{t('live.doneSummary', { summary })}</p>}
      {handled.map((c) => (
        <p key={c.id} className="handled" title={c.comment}>
          <span className="chip implemented">{t('status.implemented')}</span> {c.comment}
        </p>
      ))}
      {synced && <p>{t('live.synced', { changes: synced })}</p>}
      {/* A sync that changed no page has said what it brought. */}
      {files.length > 0 && (changed.length > 0 || !synced) && (
        <p>{t('live.changedPages', { names: changed.join(t('live.groups')) || t('live.shared') })}</p>
      )}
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
          <hr />
          {record.calls.toReversed().map((call, i) => (
            <div key={i}>{callText(call)}</div>
          ))}
        </details>
      )}
    </article>
  )
}
