import { useTranslation } from 'react-i18next'
import type { Round } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { describeFiles } from './summary.ts'

interface Props {
  act: Act
  round: Round
  current: boolean
  compared: boolean
  clean: boolean
  onCompare: (round: Round) => void
}

/** One version: what was asked for, and what came of it. */
export function RoundRow({ act, round, current, compared, clean, onCompare }: Props) {
  const { t, i18n } = useTranslation()
  const { notify } = useFeedback()
  const { number, requests, end, files } = round
  const names = describeFiles(files, (kind) => t(`files.${kind}`))

  const restore = async () => {
    if (!window.confirm(t('history.confirmRestore', { number }))) return
    if ((await act('restore_version', { number: end })) !== undefined) notify(t('notice.restored', { number }))
  }

  return (
    <article className="version" aria-current={compared ? 'true' : undefined}>
      <p>
        <b>v{number}</b> {new Date(round.time).toLocaleString(i18n.language)}
        {current && <span className="chip">{t('system.current')}</span>}
      </p>
      {number === 1 && <p>{t('history.first')}</p>}
      {requests.length > 0 && (
        <>
          <p className="muted">{t('history.asked')}</p>
          <ul>
            {requests.map((r, i) => (
              <li key={r.id || i}>
                {r.screen && `${r.screen}: `}
                {r.text}
              </li>
            ))}
          </ul>
        </>
      )}
      {round.restored && <p>{t('history.restoredFrom', { number: round.restored })}</p>}
      {number > 1 && !(round.restored && !names.length) && (
        <p>{names.length ? t('history.changedNames', { names: names.join(', ') }) : t('history.waiting')}</p>
      )}
      <div className="row">
        {(files.length > 0 || !current) && (
          <button onClick={() => onCompare(round)}>{t(files.length ? 'history.compare' : 'history.view')}</button>
        )}
        {!current && <button onClick={restore}>{t('history.restore')}</button>}
        <a className="button" download href={`/api/download?version=${end}${clean ? '&clean=1' : ''}`}>
          {t('app.download')}
        </a>
      </div>
    </article>
  )
}
