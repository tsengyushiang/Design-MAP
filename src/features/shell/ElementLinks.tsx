import { useTranslation } from 'react-i18next'
import { shorten } from '../../components/text.ts'
import { screenHref } from './screenLink.ts'

export interface LinkedElement {
  screen: string
  id: string
  text: string
}

interface Props {
  elements: LinkedElement[]
  /** Said when an element has no text. */
  unnamed: string
}

/** Where elements are, each a link that selects it on Screens. Identical ones are counted. */
export function ElementLinks({ elements, unnamed }: Props) {
  const { t } = useTranslation()
  const groups = [...Map.groupBy(elements, (e) => JSON.stringify([e.screen, e.text])).values()]
  return (
    <ul>
      {groups.map((group) => {
        const { screen, id, text } = group[0]
        return (
          <li key={id}>
            <a href={screenHref(screen, id, text)} title={t('screens.show')}>
              {screen}: {shorten(text) || unnamed}
            </a>
            {group.length > 1 && ` ×${group.length}`}
          </li>
        )
      })}
    </ul>
  )
}
