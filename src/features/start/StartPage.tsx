import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { ImportForm } from './ImportForm.tsx'
import { ProjectForm } from './ProjectForm.tsx'
import { Steps } from './Steps.tsx'

/** Shown while no project is open, and to make another one. */
export function StartPage({ state, act }: { state: State; act: Act }) {
  const { t } = useTranslation()
  return (
    <main className="page">
      <div className="card">
        <h1>{t('start.title')}</h1>
        <ProjectForm state={state} act={act} />
        {state.dataDir && <ImportForm act={act} />}
        <h2>{t('start.how')}</h2>
        <Steps />
      </div>
    </main>
  )
}
