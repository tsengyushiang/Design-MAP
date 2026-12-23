import { useTranslation } from 'react-i18next'
import { CopyField } from '../../components/CopyField.tsx'

const CONNECT = 'claude mcp add --transport http design-map http://localhost/mcp'

/** How work flows between the user and an agent. */
export function Steps() {
  const { t } = useTranslation()
  return (
    <ol className="steps">
      <li>
        <b>{t('start.connect')}</b>
        <CopyField text={CONNECT} />
      </li>
      <li>
        <b>{t('start.build')}</b>
        <CopyField text={t('start.buildRequest')} />
      </li>
      <li>
        <b>{t('start.review')}</b>
        <p className="muted">{t('start.reviewHint')}</p>
      </li>
    </ol>
  )
}
