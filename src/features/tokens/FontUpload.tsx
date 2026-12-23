import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Act } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'

const readBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })

export function FontUpload({ act }: { act: Act }) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  const [family, setFamily] = useState('')
  const [file, setFile] = useState<File | null>(null)

  const upload = async () => {
    if (!file || !window.confirm(t('system.confirmSave'))) return
    const data = await readBase64(file)
    if ((await act('add_font', { family, filename: file.name, data })) === undefined) return
    setFamily('')
    notify(t('notice.fontAdded', { family }))
  }

  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault()
        void upload()
      }}
    >
      <b>{t('tokens.addFont')}</b>
      <input
        aria-label={t('tokens.fontName')}
        placeholder={t('tokens.fontName')}
        value={family}
        onChange={(e) => setFamily(e.target.value)}
      />
      <input
        aria-label={t('tokens.fontFile')}
        type="file"
        accept=".woff2,.woff,.ttf,.otf"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />
      <button disabled={!file || !family}>{t('tokens.upload')}</button>
    </form>
  )
}
