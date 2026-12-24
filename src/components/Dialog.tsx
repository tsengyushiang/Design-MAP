import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

/** A window over the page, for what is only looked at now and then. Escape closes it. */
export function Dialog({ title, onClose, children }: Props) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-label={title}
      onClose={onClose}
      // The backdrop belongs to the dialog itself.
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="row dialog-title">
        <b>{title}</b>
        <button className="ghost" aria-label={t('common.close')} onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="dialog-body">{children}</div>
    </dialog>
  )
}
