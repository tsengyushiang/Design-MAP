import { useTranslation } from 'react-i18next'
import { useFeedback } from './feedback.ts'

/** Text to paste somewhere else, with a button that copies it. */
export function CopyField({ text }: { text: string }) {
  const { t } = useTranslation()
  const { notify } = useFeedback()

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      notify(t('notice.copied'))
    } catch {
      notify(t('notice.copyFailed'))
    }
  }

  return (
    <div className="copy">
      <code>{text}</code>
      <button type="button" onClick={copy}>
        {t('common.copy')}
      </button>
    </div>
  )
}
