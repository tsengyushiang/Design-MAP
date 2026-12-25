import { useTranslation } from 'react-i18next'
import { CopyField } from '../../components/CopyField.tsx'

/** Where an agent reaches this server: the address the app is open at. */
const connect = () => `claude mcp add --transport http design-map ${location.origin}/mcp`

/** How work flows between the user and an agent. */
export function Steps() {
  const { t } = useTranslation()
  return (
    <ol className="steps">
      <li>
        <b>{t('start.connect')}</b>
        <CopyField text={connect()} />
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
