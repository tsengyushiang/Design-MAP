import { useTranslation } from 'react-i18next'
import type { ComponentInfo } from '../../../shared/types.ts'
import { componentHref } from './route.ts'

interface Props {
  components: ComponentInfo[]
  name: string
  variant: string
  /** They are those of the open project, not of the design system. */
  own: boolean
  /** Unresolved comments per component. */
  comments: Map<string, number>
}

const GROUPS = ['project', 'system'] as const

/**
 * Components and their variants. A project shows what it made and what the design system gave it
 * one at a time: the tab of the component being looked at is the open one.
 */
export function ComponentTree({ components, name, variant, own, comments }: Props) {
  const { t } = useTranslation()
  const open = components.find((c) => c.name === name)?.from
  const shown = own ? components.filter((c) => c.from === open) : components

  return (
    <nav>
      {own && (
        <div className="segmented">
          {GROUPS.map((from) => {
            const first = components.find((c) => c.from === from)
            return (
              <button
                key={from}
                aria-pressed={from === open}
                disabled={!first}
                onClick={() => {
                  if (from !== open)
                    location.hash = componentHref({ name: first!.name, variant: first!.variants[0]?.id }, own)
                }}
              >
                {t(`components.from.${from}`)}
              </button>
            )
          })}
        </div>
      )}
      <ul className="tree">
        {shown.map((c) => (
          <li key={c.name}>
            <b>{c.name}</b>
            {!!comments.get(c.name) && <span className="badge">{comments.get(c.name)}</span>}
            <ul>
              {c.variants.map((v) => (
                <li key={v.id}>
                  <a
                    href={componentHref({ name: c.name, variant: v.id }, own)}
                    aria-current={c.name === name && v.id === variant ? 'true' : undefined}
                  >
                    {v.title}
                  </a>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </nav>
  )
}
