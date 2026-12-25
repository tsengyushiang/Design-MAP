import { useTranslation } from 'react-i18next'
import { Dialog } from './Dialog.tsx'

export interface Question {
  message: string
  /** What the button that goes ahead says. */
  action: string
  answer: (yes: boolean) => void
}

/** Asked before something that cannot be undone. Escape and the backdrop say no. */
export function ConfirmDialog({ message, action, answer }: Question) {
  const { t } = useTranslation()
  return (
    <Dialog title={action} onClose={() => answer(false)}>
      <p>{message}</p>
      <div className="row dialog-actions">
        <button autoFocus onClick={() => answer(false)}>
          {t('common.cancel')}
        </button>
        <button className="danger" onClick={() => answer(true)}>
          {action}
        </button>
      </div>
    </Dialog>
  )
}
