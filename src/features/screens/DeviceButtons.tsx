import { useTranslation } from 'react-i18next'
import { Icon } from '../../components/Icon.tsx'
import { WIDTHS } from './types.ts'

const DEVICES = [
  { size: 'mobile', label: '390' },
  { size: 'tablet', label: '768' },
  { size: 'desktop', label: '1440' },
] as const

/** The width of the preview, one button for each device, at its top left. */
export function DeviceButtons({ width, onWidth }: { width: string; onWidth: (width: string) => void }) {
  const { t } = useTranslation()
  return (
    <div className="view-toggles devices" role="group" aria-label={t('screens.width')}>
      {DEVICES.map(({ size, label }) => (
        <button
          key={size}
          className={WIDTHS[size].width === width ? 'primary' : 'ghost'}
          title={`${t(`screens.${size}`)} ${label}`}
          aria-label={`${t(`screens.${size}`)} ${label}`}
          aria-pressed={WIDTHS[size].width === width}
          onClick={() => onWidth(WIDTHS[size].width)}
        >
          <Icon name={size} />
        </button>
      ))}
    </div>
  )
}
