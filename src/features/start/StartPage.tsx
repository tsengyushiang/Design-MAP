import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { projectHref } from '../shell/address.ts'
import { ProjectForm } from './ProjectForm.tsx'
import { Steps } from './Steps.tsx'

/** Shown while no project is open, and to make another one. */
export function StartPage({ state, act }: { state: State; act: Act }) {
  const { t } = useTranslation()
  return (
    <main className="page">
      <div className="card">
        <h1>{t('start.title')}</h1>
        {state.projects.length > 0 && (
          <>
            <h2>{t('start.existing')}</h2>
            <div className="chips">
              {state.projects.map((name) => (
                <button key={name} onClick={() => (location.hash = projectHref(name))}>
                  {name}
                </button>
              ))}
            </div>
          </>
        )}
        <ProjectForm state={state} act={act} />
        <h2>{t('start.how')}</h2>
        <Steps />
      </div>
    </main>
  )
}
