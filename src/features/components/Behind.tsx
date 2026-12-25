import { useTranslation } from 'react-i18next'
import type { State, SystemItem } from '../../../shared/types.ts'

const CHANGES = ['added', 'changed', 'removed'] as const
const KINDS = ['component', 'token', 'term', 'styles', 'font'] as const

/** Things of the design system in words, by what happened to them; "" for none. */
export function useItemsText() {
  const { t, i18n } = useTranslation()
  // The word in the language shown, or else in English, or in whichever there is.
  const named = ({ name, words = {} }: SystemItem) =>
    words[i18n.language] || words.en || Object.values(words).find(Boolean) || name
  return (items: SystemItem[]) => {
    const changes = CHANGES.flatMap((change) => {
      const kinds = KINDS.flatMap((kind) => {
        const names = items.filter((i) => i.change === change && i.kind === kind).map(named)
        return names.length ? [t(`behind.${kind}`, { names: names.join(t('live.separator')) })] : []
      })
      return kinds.length ? [t(`behind.${change}`, { what: kinds.join(t('live.separator')) })] : []
    })
    return changes.join(t('live.groups'))
  }
}

/** What the design system has that this project has not taken over yet, by name. */
export function Behind({ items }: { items: SystemItem[] }) {
  const { t } = useTranslation()
  const text = useItemsText()(items)
  if (!text) return null
  return (
    <p className="behind" role="status">
      {t('behind.title', { changes: text })}
    </p>
  )
}

/** Which pages still show a word to avoid; gone once they are changed. */
export function Avoided({ state }: { state: State }) {
  const { t } = useTranslation()
  if (!state.avoided.length) return null
  const files = [...new Set(state.avoided.map((a) => a.file))]
  const told = (spec: boolean) =>
    files
      .filter((file) => file.startsWith('spec/') === spec)
      .map((file) => {
        const page = spec
          ? state.spec.find((s) => s.file === file)?.title
          : state.map.screens.find((s) => s.file === file)?.title
        const found = state.avoided.filter((a) => a.file === file)
        return t('behind.onPage', { page: page ?? file, words: found.map((a) => a.word).join(t('live.separator')) })
      })
      .join(t('live.separator'))
  const spec = told(true)
  const pages = [told(false), spec && t('live.specPages', { names: spec })].filter(Boolean).join(t('live.groups'))
  return (
    <p
      className="behind"
      role="status"
      title={[...new Set(state.avoided.map((a) => `${a.word} → ${a.use}`))].join('\n')}
    >
      {t('behind.words', { pages })}
    </p>
  )
}
