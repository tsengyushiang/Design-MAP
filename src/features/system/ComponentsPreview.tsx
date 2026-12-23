import { useTranslation } from 'react-i18next'
import { Preview } from '../../components/Preview.tsx'

/** The shared components on a screen of their own, in the language of the app. */
export function ComponentsPreview({ revision }: { revision: number }) {
  const { t, i18n } = useTranslation()
  return (
    <Preview
      screen="components"
      version="system"
      query={`?lang=${i18n.language}`}
      revision={revision}
      title={t('system.sample')}
    />
  )
}
