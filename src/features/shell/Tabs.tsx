import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { Icon } from '../../components/Icon.tsx'
import { leaveProject } from './address.ts'
import { AREAS, hrefOf } from './pages.ts'
import { ExportDialog } from './ExportDialog.tsx'
import type { Route } from './route.ts'
import { ShareDialog } from './ShareDialog.tsx'

/** The pages of a project, and what applies to all of them. */
export function Tabs({ area, name, state, act }: Route & { state: State; act: Act }) {
  const { t } = useTranslation()
  const { confirm } = useFeedback()
  const [open, setOpen] = useState<'share' | 'export' | null>(null)
  const close = () => setOpen(null)
  const remove = async () => {
    if (!(await confirm(t('app.confirmDeleteProject', { name: state.name }), t('common.delete')))) return
    if ((await act('delete_project', { path: state.name })) !== undefined) leaveProject()
  }
  const project = { name: state.name, inFolder: !!state.dataDir, onClose: close }
  return (
    <>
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
        <button
          className="ghost icon"
          title={t('app.share')}
          aria-label={t('app.share')}
          onClick={() => setOpen('share')}
        >
          <Icon name="share" />
        </button>
        <button
          className="ghost icon"
          title={t('app.exportProject')}
          aria-label={t('app.exportProject')}
          onClick={() => setOpen('export')}
        >
          <Icon name="archive" />
        </button>
        {/* Here, not in the list of projects: a slip while choosing one must not delete it. */}
        {state.dataDir && (
          <button
            className="ghost icon danger"
            title={t('app.deleteProject', { name: state.name })}
            aria-label={t('app.deleteProject', { name: state.name })}
            onClick={() => void remove()}
          >
            <Icon name="remove" />
          </button>
        )}
      </div>
      {open === 'share' && <ShareDialog {...project} />}
      {open === 'export' && <ExportDialog {...project} />}
    </>
  )
}
