import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { FileDiff } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { PendingCard } from './PendingCard.tsx'
import { SystemDiff } from './SystemDiff.tsx'
import { SystemVersionRow } from './SystemVersionRow.tsx'

/** Every change made to the design system, newest first, with the chosen one's lines beside the list. */
export function SystemHistoryPage({ state, act }: PageProps) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  const latest = state.systemVersions.at(-1)?.number ?? 1
  // Nothing chosen yet means what is not saved, or else the latest version.
  const [chosen, setChosen] = useState<number | null>(null)
  const pending = state.systemPending
  const number = chosen === null || (chosen === 0 && !pending) ? (pending ? 0 : latest) : chosen
  const [diff, setDiff] = useState<{ number: number; files: FileDiff[] } | null>(null)

  useEffect(() => {
    // The first version has nothing before it.
    if (number !== 1)
      void act<FileDiff[]>('get_system_diff', { number }).then((files) => files && setDiff({ number, files }))
  }, [act, number, pending])

  const save = async (message: string) => {
    if ((await act('save_system_version', { message })) === undefined) return
    setChosen(null)
    notify(t('notice.saved', { file: t('areas.system') }))
  }

  const discard = async () => {
    if (!window.confirm(t('system.confirmDiscard'))) return
    if ((await act('discard_system_changes')) !== undefined) setChosen(null)
  }

  const restore = async (version: number) => {
    if (!window.confirm(t('system.confirmRestore', { number: version }))) return
    const input = { number: version, summary: t('system.restoreSummary', { number: version }) }
    if ((await act('restore_system_version', input)) === undefined) return
    setChosen(null)
    notify(t('notice.restored', { number: version }))
  }

  return (
    <main className="history">
      <div className="scroll">
        {pending && (
          <PendingCard
            pending={pending}
            shown={number === 0}
            onShow={() => setChosen(0)}
            onSave={(message) => void save(message)}
            onDiscard={() => void discard()}
          />
        )}
        {[...state.systemVersions].reverse().map((v) => (
          <SystemVersionRow
            key={v.number}
            version={v}
            current={v.number === latest}
            shown={v.number === number}
            onShow={setChosen}
            onRestore={restore}
          />
        ))}
      </div>
      <div className="stage diffs">
        {number === 1 ? <p>{t('system.first')}</p> : diff?.number === number && <SystemDiff files={diff.files} />}
      </div>
    </main>
  )
}
