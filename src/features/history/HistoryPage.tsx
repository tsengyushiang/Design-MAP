import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Round, VersionChange } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { Comparison } from './Comparison.tsx'
import { RoundRow } from './RoundRow.tsx'

export function HistoryPage({ state, act, revision }: PageProps) {
  const { t } = useTranslation()
  const [shown, setShown] = useState<{ number: number; change: VersionChange } | null>(null)
  const [clean, setClean] = useState(false)

  const compare = async ({ number, base, end }: Round) => {
    const change = await act<VersionChange>('get_version', { number: end, base })
    if (change) setShown({ number, change })
  }

  return (
    <main className="history">
      <div className="scroll">
        <label className="row">
          <input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} />
          {t('history.clean')}
        </label>
        {[...state.rounds].reverse().map((round, i) => (
          <RoundRow
            key={round.number}
            act={act}
            round={round}
            current={i === 0}
            compared={round.number === shown?.number}
            clean={clean}
            onCompare={compare}
          />
        ))}
      </div>
      <div className="stage">
        {shown ? (
          <Comparison
            key={shown.number}
            number={shown.number}
            change={shown.change}
            comments={state.comments}
            start={state.map.start}
            revision={revision}
          />
        ) : (
          <p>{t('history.hint')}</p>
        )}
      </div>
    </main>
  )
}
