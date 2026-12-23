import { useTranslation } from 'react-i18next'
import type { ApiError } from '../api/types.ts'

export function ErrorBanner({ error, onClose }: { error: ApiError; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="error" role="alert">
      <span>{error.code ? t(`errors.${error.code}` as 'errors.internal', error.params ?? {}) : error.message}</span>
      <button className="ghost" onClick={onClose}>
        {t('common.close')}
      </button>
    </div>
  )
}
