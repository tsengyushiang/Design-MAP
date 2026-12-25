import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Act } from '../../api/types.ts'
import { projectHref } from '../shell/address.ts'

/** Makes a project of an exported file, under its own name or another. */
export function ImportForm({ act }: { act: Act }) {
  const { t } = useTranslation()
  const id = useId()
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (!file) return
        if ((await act(`import?name=${encodeURIComponent(name)}`, file)) === undefined) return
        location.hash = projectHref(name)
      }}
    >
      <label htmlFor={id}>{t('app.importProject')}</label>
      <input
        id={id}
        type="file"
        accept=".designmap"
        onChange={(e) => {
          const chosen = e.target.files?.[0] ?? null
          setFile(chosen)
          // A browser numbers a file saved twice.
          setName(chosen?.name.replace(/( \(\d+\))?\.designmap$/i, '') ?? '')
        }}
      />
      {file && (
        <div className="row">
          <input
            className="grow"
            aria-label={t('app.projectName')}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="primary" disabled={!name.trim()}>
            {t('app.import')}
          </button>
        </div>
      )}
    </form>
  )
}
