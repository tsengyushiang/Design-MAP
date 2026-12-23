import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PageProps } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { Preview, type PreviewMessage } from '../../components/Preview.tsx'
import { screenHref } from '../shell/screenLink.ts'
import { KindCard } from './KindCard.tsx'
import { parseStyle } from './style.ts'
import type { Item } from './types.ts'

const KINDS = {
  button: 'suggestions.button',
  heading: 'suggestions.heading',
  input: 'suggestions.input',
  link: 'suggestions.linkKind',
  card: 'suggestions.card',
} as const

/** Elements of one kind that do not look alike. Choosing a look adds comments that make the others match. */
export function Suggestions({ state, act, revision }: PageProps) {
  const { t } = useTranslation()
  const [found, setFound] = useState<Record<string, PreviewMessage['items']>>({})
  const { notify } = useFeedback()
  const screens = state.map.screens
  const items: Item[] = screens.flatMap((s) => (found[s.id] ?? []).map((item) => ({ ...item, screen: s.id })))
  const label = (kind: string) => t(KINDS[kind as keyof typeof KINDS])

  const different = [...Map.groupBy(items, (i) => `${i.kind}:${i.variant}`)].flatMap(([group, ofKind]) => {
    const kind = ofKind[0].kind
    const styles = Map.groupBy(ofKind, (i) => i.style)
    // A kind is settled when at most one of its looks has not been accepted.
    const open = [...styles.keys()].filter((style) => !state.allowed.includes(`${kind}|${style}`))
    return styles.size > 1 && open.length > 0 ? [{ group, kind, styles }] : []
  })

  const applyStandard = async (kind: string, example: Item, others: Item[]) => {
    const added: Item[] = []
    for (const item of others) {
      const comment = t('suggestions.changeText', {
        kind: label(kind),
        text: example.text || label(kind),
        screen: example.screen,
        style: t('suggestions.describe', parseStyle(example.style)),
      })
      const exists = state.comments.some(
        (c) => c.elementId === item.id && c.comment === comment && c.status !== 'resolved',
      )
      const input = { screen: item.screen, elementId: item.id, comment, reference: example.id }
      if (!exists && (await act('add_comment', input)) !== undefined) added.push(item)
    }
    // Say where the comments went: they may be on screens that are not shown.
    const where = [...new Set(added.map((i) => i.screen))]
    notify(
      t('suggestions.added', { count: added.length, screens: where.join(', ') }),
      added[0] && { href: screenHref(added[0].screen, added[0].id, added[0].text), label: t('screens.show') },
    )
  }

  return (
    <>
      {/* Screens are rendered off view to read their computed styles. */}
      <div className="offscreen" aria-hidden="true">
        {screens.map((s) => (
          <Preview
            key={s.id}
            screen={s.id}
            title={s.id}
            revision={revision}
            width="1200px"
            config={{ audit: true }}
            onMessage={(m) => {
              if (m.type === 'audit') setFound((all) => ({ ...all, [s.id]: m.items }))
            }}
          />
        ))}
      </div>
      {different.length > 0 && (
        <details className="suggestions">
          <summary>{t('suggestions.title', { count: different.length })}</summary>
          <p className="muted">{t('suggestions.help')}</p>
          {different.map(({ group, kind, styles }) => (
            <KindCard
              key={group}
              kind={kind}
              title={label(kind)}
              styles={styles}
              allowed={state.allowed}
              onStandard={(style) => {
                const others = [...styles]
                  .filter(([other]) => other !== style && !state.allowed.includes(`${kind}|${other}`))
                  .flatMap(([, elements]) => elements)
                void applyStandard(kind, styles.get(style)![0], others)
              }}
              onAllow={(style, allowed) => void act('set_allowed', { signature: `${kind}|${style}`, allowed })}
            />
          ))}
        </details>
      )}
    </>
  )
}
