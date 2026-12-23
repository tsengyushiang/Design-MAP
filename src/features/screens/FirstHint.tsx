import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Steps } from '../start/Steps.tsx'

/** The next steps, for a project nobody has worked on yet. */
export function FirstHint({ project }: { project: string }) {
  const { t } = useTranslation()
  const key = `design-map.hint.${project}`
  const [hidden, setHidden] = useState(() => localStorage.getItem(key) !== null)
  if (hidden) return null

  return (
    <section className="first-hint">
      <div className="row">
        <h2>{t('start.how')}</h2>
        <span className="spacer" />
        <button
          className="ghost"
          onClick={() => {
            localStorage.setItem(key, 'hidden')
            setHidden(true)
          }}
        >
          {t('start.dismiss')}
        </button>
      </div>
      <Steps />
    </section>
  )
}
