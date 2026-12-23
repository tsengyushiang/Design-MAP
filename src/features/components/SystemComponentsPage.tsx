import { useTranslation } from 'react-i18next'
import type { PageProps } from '../../api/types.ts'
import { CopyField } from '../../components/CopyField.tsx'
import { ComponentsPreview } from '../system/ComponentsPreview.tsx'

/** The component definitions. Their copies are managed in each project. */
export function SystemComponentsPage({ state, revision }: PageProps) {
  const { t } = useTranslation()
  return (
    <main className="history">
      <div className="scroll">
        {!state.systemComponents.length && <p>{t('components.empty')}</p>}
        <ul>
          {state.systemComponents.map((name) => (
            <li key={name}>
              <b>{name}</b>
            </li>
          ))}
        </ul>
        {state.systemComponents.length > 0 && (
          <>
            <p>{t('components.change')}</p>
            <CopyField text={t('components.changeRequest')} />
            <p className="muted">{t('components.afterChange')}</p>
          </>
        )}
      </div>
      <div className="stage">
        <ComponentsPreview revision={revision} />
      </div>
    </main>
  )
}
