import { useTranslation } from 'react-i18next'
import { parseStyle } from './style.ts'

/** What a style looks like, next to its main facts. */
export function StyleSample({ style }: { style: string }) {
  const { t } = useTranslation()
  const s = parseStyle(style)
  const look = {
    background: s.background,
    color: s.color,
    fontWeight: s.weight,
    fontSize: s.size,
    fontFamily: s.family,
    padding: s.padding,
    borderRadius: s.radius,
    borderWidth: s.border.split(' ')[0],
    borderStyle: s.border.split(' ')[1],
  }
  return (
    <div className="row">
      <span className="sample" style={look} aria-hidden="true">
        {t('suggestions.sample')}
      </span>
      <span className="muted">{t('suggestions.summary', { ...s, family: s.family.split(',')[0] })}</span>
    </div>
  )
}
