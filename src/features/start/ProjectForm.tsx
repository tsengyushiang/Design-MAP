import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'

/** Creates a project. Without a data folder a project is a path, which can also be opened. */
export function ProjectForm({ state, act }: { state: State; act: Act }) {
  const { t } = useTranslation()
  const id = useId()
  const [path, setPath] = useState('')
  const label = t(state.dataDir ? 'app.projectName' : 'app.projectPath')

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void act('create_project', { path })
      }}
    >
      <label htmlFor={id}>{t('app.newProject')}</label>
      <div className="row">
        <input id={id} className="grow" placeholder={label} value={path} onChange={(e) => setPath(e.target.value)} />
        <button className="primary" disabled={!path.trim()}>
          {t('app.create')}
        </button>
        {!state.dataDir && (
          <button type="button" disabled={!path.trim()} onClick={() => act('open_project', { path })}>
            {t('app.open')}
          </button>
        )}
      </div>
    </form>
  )
}
