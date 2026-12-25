import { useTranslation } from 'react-i18next'
import { WIDTHS } from './types.ts'

/** Widths as nested bars above the preview, narrower for a narrower screen, each wide enough to read. */
const BARS = [
  { size: 'desktop', bar: '100%', label: '1440' },
  { size: 'tablet', bar: 'max(53%, 240px)', label: '768' },
  { size: 'mobile', bar: 'max(27%, 100px)', label: '390' },
] as const

export function DeviceBar({ width, onWidth }: { width: string; onWidth: (width: string) => void }) {
  const { t } = useTranslation()
  return (
    <div className="device-bar" role="group" aria-label={t('screens.width')}>
      {BARS.map(({ size, bar, label }) => (
        <button
          key={size}
          className={size}
          style={{ width: `min(${bar}, 100%)` }}
          title={`${t(`screens.${size}`)} ${label}`}
          aria-label={`${t(`screens.${size}`)} ${label}`}
          aria-pressed={WIDTHS[size].width === width}
          onClick={() => onWidth(WIDTHS[size].width)}
        >
          <span>
            <span className="word">{t(`screens.${size}`)} </span>
            {label}
          </span>
        </button>
      ))}
    </div>
  )
}
