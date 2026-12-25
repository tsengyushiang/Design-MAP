import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '../../components/Dialog.tsx'

export function ExportDialog({ name, inFolder, onClose }: { name: string; inFolder: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const [records, setRecords] = useState(true)
  const query = new URLSearchParams()
  if (inFolder) query.set('project', name)
  if (!records) query.set('records', '0')

  return (
    <Dialog title={t('app.exportProject')} onClose={onClose}>
      <label className="check">
        <input type="checkbox" checked={records} onChange={(e) => setRecords(e.target.checked)} />
        {t('app.withRecords')}
      </label>
      <div className="row dialog-actions">
        <a className="button primary" href={`/api/export?${query}`} download onClick={onClose}>
          {t('app.export')}
        </a>
      </div>
    </Dialog>
  )
}
