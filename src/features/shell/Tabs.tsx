import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { ICONS } from '../../components/icons.ts'
import { leaveProject } from './address.ts'
import { AREAS, hrefOf } from './pages.ts'
import type { Route } from './route.ts'

/** The pages of a project, and what applies to all of them. */
export function Tabs({ area, name, state, act }: Route & { state: State; act: Act }) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  const remove = async () => {
    if (!window.confirm(t('app.confirmDeleteProject', { name: state.name }))) return
    if ((await act('delete_project', { path: state.name })) !== undefined) leaveProject()
  }
  return (
    <div className="tabs">
      {Object.entries(AREAS[area]).map(([key, page]) => (
        <a
          key={key}
          href={hrefOf(area, key)}
          title={t(page.intro as 'intro.screens')}
          aria-current={key === name ? 'page' : undefined}
        >
          {t(page.title as 'tabs.screens')}
        </a>
      ))}
      <span className="spacer" />
      {/* What it does is still to be made. */}
      <button
        className="ghost icon"
        title={t('app.share')}
        aria-label={t('app.share')}
        onClick={() => notify(t('app.shareSoon'))}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d={ICONS.share} />
        </svg>
      </button>
      <a
        className="button ghost icon"
        title={t('app.download')}
        aria-label={t('app.download')}
        href={state.dataDir ? `/api/download?project=${encodeURIComponent(state.name)}` : '/api/download'}
        download
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d={ICONS.download} />
        </svg>
      </a>
      {/* Here, not in the list of projects: a slip while choosing one must not delete it. */}
      {state.dataDir && (
        <button
          className="ghost icon danger"
          title={t('app.deleteProject', { name: state.name })}
          aria-label={t('app.deleteProject', { name: state.name })}
          onClick={() => void remove()}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d={ICONS.remove} />
          </svg>
        </button>
      )}
    </div>
  )
}
