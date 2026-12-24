import { useTranslation } from 'react-i18next'
import { CopyField } from '../../components/CopyField.tsx'

/**
 * Where an agent reaches this server: the address the app is open at. Agents do not resolve names
 * under .localhost, which only browsers treat as this computer.
 */
function connect() {
  const { protocol, hostname, port } = location
  const host = hostname.endsWith('.localhost') ? 'localhost' : hostname
  return `claude mcp add --transport http design-map ${protocol}//${host}${port && `:${port}`}/mcp`
}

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
