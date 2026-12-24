import { useTranslation } from 'react-i18next'
import type { SystemVersion } from '../../../shared/types.ts'

interface Props {
  version: SystemVersion
  current: boolean
  /** Its changes are the ones beside the list. */
  shown: boolean
  onShow: (number: number) => void
  onRestore: (number: number) => void
}

export function SystemVersionRow({ version, current, shown, onShow, onRestore }: Props) {
  const { t, i18n } = useTranslation()
  const { number, items } = version

  return (
    <article className="version pick" aria-current={shown ? 'true' : undefined} onClick={() => onShow(number)}>
      <p>
        {/* The whole card can be clicked; this button is for the keyboard. */}
        <button className="ghost" aria-pressed={shown}>
          <b>v{number}</b>
        </button>{' '}
        {new Date(version.time).toLocaleString(i18n.language)} · {t(`source.${version.source}` as 'source.app')}
        {current && <span className="chip">{t('system.current')}</span>}
      </p>
      {number === 1 && <p>{t('system.first')}</p>}
      {version.message && <p>{version.message}</p>}
      {items.length > 0 && (
        <ul>
          {items.map((item) => (
            <li key={`${item.kind} ${item.name}`}>
              {t(`system.kind.${item.kind}`)} {item.name && <b>{item.name}</b>} · {t(`system.change.${item.change}`)}
            </li>
          ))}
        </ul>
      )}
      {!current && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            onRestore(number)
          }}
        >
          {t('history.restore')}
        </button>
      )}
    </article>
  )
}
