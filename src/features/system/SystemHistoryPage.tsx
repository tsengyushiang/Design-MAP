import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { FileDiff } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { SystemDiff } from './SystemDiff.tsx'
import { SystemVersionRow } from './SystemVersionRow.tsx'

/** Every change made to the design system, newest first, with the chosen one's lines beside the list. */
export function SystemHistoryPage({ state, act }: PageProps) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  const latest = state.systemVersions.at(-1)?.number ?? 1
  // Nothing chosen yet means the latest one, also when a new one arrives.
  const [chosen, setChosen] = useState<number | null>(null)
  const number = chosen ?? latest
  const [diff, setDiff] = useState<{ number: number; files: FileDiff[] } | null>(null)

  useEffect(() => {
    // The first version has nothing before it.
    if (number > 1)
      void act<FileDiff[]>('get_system_diff', { number }).then((files) => files && setDiff({ number, files }))
  }, [act, number])

  const restore = async (version: number) => {
    if (!window.confirm(t('system.confirmRestore', { number: version }))) return
    if ((await act('restore_system_version', { number: version })) === undefined) return
    setChosen(null)
    notify(t('notice.restored', { number: version }))
  }

  return (
    <main className="history">
      <div className="scroll">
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
