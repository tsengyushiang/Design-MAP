import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import type { Kind } from './groups.ts'

/** The property that shows what a token of each kind does. */
const PROPERTY: Record<Exclude<Kind, 'other'>, keyof CSSProperties> = {
  color: 'background',
  'font-family': 'fontFamily',
  'font-size': 'fontSize',
  'font-weight': 'fontWeight',
  'line-height': 'lineHeight',
  space: 'width',
  radius: 'borderRadius',
  shadow: 'boxShadow',
}
const TEXT: Kind[] = ['font-family', 'font-size', 'font-weight', 'line-height']

export function Specimen({ kind, name }: { kind: Kind; name: string }) {
  const { t } = useTranslation()
  const style = kind === 'other' ? undefined : { [PROPERTY[kind]]: `var(${name})` }

  return (
    <span className={`specimen ${kind}`} aria-hidden="true">
      {TEXT.includes(kind) ? (
        <span style={style}>{t(kind === 'line-height' ? 'tokens.paragraphSample' : 'tokens.textSample')}</span>
      ) : (
        <i style={style} />
      )}
    </span>
  )
}
