import { useTranslation } from 'react-i18next'

export function ChangedMark() {
  const { t } = useTranslation()
  return <span className="changed-mark" role="img" title={t('screens.changed')} aria-label={t('screens.changed')} />
}

/** How many in a folder changed: its rows may be folded away or out of sight. */
export function ChangedCount({ count }: { count: number }) {
  const { t } = useTranslation()
  if (!count) return null
  return (
    <span className="changed-count" title={t('screens.changed')}>
      {count}
    </span>
  )
}
