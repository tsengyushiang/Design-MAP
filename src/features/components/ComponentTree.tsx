import { useTranslation } from 'react-i18next'
import type { ComponentInfo } from '../../../shared/types.ts'
import { componentHref, NONE_OWN, SHEETS, sheetLabel } from './route.ts'

export type Group = 'project' | 'system'

interface Props {
  components: ComponentInfo[]
  /** The part being looked at: what a project made, or the design system and copies of it. */
  group: Group
  name: string
  variant: string
  /** They are those of the open project, not of the design system. */
  own: boolean
  /** Unresolved comments per component. */
  comments: Map<string, number>
}

const GROUPS: Group[] = ['project', 'system']

/**
 * What a design consists of: the tokens, the terminology and the components with their variants.
 * A project shows what it made and what the design system gave it one at a time.
 */
export function ComponentTree({ components, group, name, variant, own, comments }: Props) {
  const { t } = useTranslation()
  const shown = own ? components.filter((c) => c.from === group) : components

  const open = (from: Group) => {
    const first = components.find((c) => c.from === 'project')
    const to = from === 'system' ? { name: SHEETS[0] } : first ? { name: first.name } : { name: NONE_OWN }
    location.hash = componentHref(to, own)
  }
  const link = (to: { name: string; variant?: string }, text: string, current: boolean) => (
    <a href={componentHref(to, own)} aria-current={current ? 'true' : undefined}>
      <span>{text}</span>
      {!!comments.get(to.name) && !to.variant && <span className="badge">{comments.get(to.name)}</span>}
    </a>
  )

  return (
    <nav className="library">
      {own && (
        <div className="segmented">
          {GROUPS.map((from) => (
            <button key={from} aria-pressed={from === group} onClick={() => from !== group && open(from)}>
              {t(`components.from.${from}`)}
            </button>
          ))}
        </div>
      )}
      {group === 'system' && (
        <>
          <h3>{t('components.basics')}</h3>
          <ul>
            {SHEETS.map((sheet) => (
              <li key={sheet}>{link({ name: sheet }, t(sheetLabel(sheet)), name === sheet)}</li>
            ))}
          </ul>
        </>
      )}
      <h3>{t('components.list')}</h3>
      {!shown.length && <p className="muted">{t(group === 'project' ? 'components.noneOwn' : 'components.empty')}</p>}
      <ul>
        {shown.map((c) =>
          // One way to look at it needs no list under its name.
          c.variants.length > 1 ? (
            <li key={c.name} className="with-variants">
              <span className="component-name">
                <span>{c.name}</span>
                {!!comments.get(c.name) && <span className="badge">{comments.get(c.name)}</span>}
              </span>
              <ul className="variants">
                {c.variants.map((v) => (
                  <li key={v.id}>
                    {link({ name: c.name, variant: v.id }, v.title, c.name === name && v.id === variant)}
                  </li>
                ))}
              </ul>
            </li>
          ) : (
            <li key={c.name}>{link({ name: c.name }, c.name, c.name === name)}</li>
          ),
        )}
      </ul>
    </nav>
  )
}
