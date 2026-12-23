import type { TFunction } from 'i18next'
import type { Interaction } from '../../../shared/types.ts'
import { shorten } from '../../components/text.ts'
import { elementKind } from '../screens/types.ts'

export function triggerText(t: TFunction, link: Interaction): string {
  return link.elementText
    ? t('map.click', { text: shorten(link.elementText, 20) })
    : t('map.clickElement', { kind: t(`element.${elementKind(link.elementTag ?? '')}`) })
}

/** The changes of blocks made by one click belong together. A link to a screen stands alone. */
export function groupByTrigger(interactions: Interaction[]): Interaction[][] {
  return [...Map.groupBy(interactions, (i) => (i.targets ? `${i.from} ${i.element}` : i.id)).values()]
}
