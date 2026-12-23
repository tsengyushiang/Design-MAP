import { useTranslation } from 'react-i18next'
import { WIDTHS } from './types.ts'

/** Widths as nested bars above the preview, each as wide as the screen it stands for. */
const BARS = [
  { size: 'desktop', max: '1440px', label: '1440' },
  { size: 'tablet', max: WIDTHS.tablet.width, label: '768' },
  { size: 'mobile', max: WIDTHS.mobile.width, label: '390' },
] as const

export function DeviceBar({ width, onWidth }: { width: string; onWidth: (width: string) => void }) {
  const { t } = useTranslation()
  return (
    <div className="device-bar" role="group" aria-label={t('screens.width')}>
      {BARS.map(({ size, max, label }) => (
        <button
          key={size}
          className={size}
          style={{ width: `min(${max}, 100%)` }}
          aria-pressed={WIDTHS[size].width === width}
          onClick={() => onWidth(WIDTHS[size].width)}
        >
          <span>
            {t(`screens.${size}`)} {label}
          </span>
        </button>
      ))}
    </div>
  )
}
