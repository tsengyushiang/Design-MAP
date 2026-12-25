import { useTranslation } from 'react-i18next'
import { CopyField } from '../../components/CopyField.tsx'
import { Dialog } from '../../components/Dialog.tsx'
import { Icon } from '../../components/Icon.tsx'
import { shareHref } from './address.ts'

/** Hands the project on: the files to deliver, or an address. */
export function ShareDialog({ name, inFolder, onClose }: { name: string; inFolder: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog title={t('app.share')} onClose={onClose}>
      <a
        className="button"
        href={inFolder ? `/api/download?project=${encodeURIComponent(name)}` : '/api/download'}
        download
      >
        <Icon name="download" />
        {t('app.download')}
      </a>
      <p>
        <b>{t('app.shareLink')}</b>
      </p>
      {/* The page it leads to is still to be made. */}
      <CopyField text={`${location.origin}/${shareHref(name)}`} />
      <p className="muted">{t('app.shareSoon')}</p>
    </Dialog>
  )
}
