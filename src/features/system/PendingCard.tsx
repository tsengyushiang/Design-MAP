import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PendingChanges } from '../../../shared/types.ts'

interface Props {
  pending: PendingChanges
  shown: boolean
  onShow: () => void
  onSave: (message: string) => void
  onDiscard: () => void
}

/** The changes waiting to become a version, with the sentence that will name it. */
export function PendingCard({ pending, shown, onShow, onSave, onDiscard }: Props) {
  const { t } = useTranslation()
  // Until the person types, the box follows what agents say.
  const [typed, setTyped] = useState<string | null>(null)
  const listed = pending.items
    .map((i) => `${t(`system.kind.${i.kind}`)} ${i.name} ${t(`system.change.${i.change}`)}`)
    .join(', ')
  const message = typed ?? (pending.summaries.join('; ') || listed)

  return (
    <form
      className="version pick pending"
      aria-current={shown ? 'true' : undefined}
      onClick={onShow}
      onSubmit={(e) => {
        e.preventDefault()
        onSave(message)
      }}
    >
      <p>
        <b>{t('system.unsaved')}</b>
      </p>
      {listed && <p className="muted">{listed}</p>}
      <input aria-label={t('system.message')} value={message} onChange={(e) => setTyped(e.target.value)} />
      <div className="row">
        <button className="primary" disabled={!message.trim()}>
          {t('system.saveVersion')}
        </button>
        <button type="button" onClick={onDiscard}>
          {t('system.discard')}
        </button>
      </div>
    </form>
  )
}
