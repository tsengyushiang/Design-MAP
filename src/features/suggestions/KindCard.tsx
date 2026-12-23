import { useTranslation } from 'react-i18next'
import { ElementLinks } from '../shell/ElementLinks.tsx'
import { StyleSample } from './StyleSample.tsx'
import type { Item } from './types.ts'

interface Props {
  kind: string
  title: string
  styles: Map<string, Item[]>
  allowed: string[]
  onStandard: (style: string) => void
  onAllow: (style: string, allowed: boolean) => void
}

/** One kind of element, with a card for every way it looks. */
export function KindCard({ kind, title, styles, allowed, onStandard, onAllow }: Props) {
  const { t } = useTranslation()
  return (
    <article>
      <h3>
        {title} · {t('suggestions.styles', { count: styles.size })}
      </h3>
      <div className="looks">
        {[...styles].map(([style, group]) => {
          const accepted = allowed.includes(`${kind}|${style}`)
          const others = [...styles].some(([other]) => other !== style && !allowed.includes(`${kind}|${other}`))
          return (
            <section key={style} className="look">
              <StyleSample style={style} />
              <ElementLinks elements={group} unnamed={title} />
              <div className="row">
                <button className="primary" disabled={!others} onClick={() => onStandard(style)}>
                  {t('suggestions.standard')}
                </button>
                <button aria-pressed={accepted} onClick={() => onAllow(style, !accepted)}>
                  {t(accepted ? 'suggestions.accepted' : 'suggestions.accept')}
                </button>
              </div>
            </section>
          )
        })}
      </div>
    </article>
  )
}
