import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ComponentInfo } from '../../../shared/types.ts'
import { componentHref } from './route.ts'

interface Props {
  components: ComponentInfo[]
  name: string
  variant: string
  /** Unresolved comments per component. */
  comments: Map<string, number>
}

/** Components and their variants, with search. */
export function ComponentTree({ components, name, variant, comments }: Props) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const wanted = search.trim().toLowerCase()
  const has = (text: string) => text.toLowerCase().includes(wanted)
  const found = components.filter((c) => has(c.name) || c.variants.some((v) => has(v.title)))

  return (
    <nav>
      <input
        type="search"
        aria-label={t('components.search')}
        placeholder={t('components.search')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <ul className="tree">
        {found.map((c) => (
          <li key={c.name}>
            <b>{c.name}</b>
            {!!comments.get(c.name) && <span className="badge">{comments.get(c.name)}</span>}
            <ul>
              {c.variants
                .filter((v) => has(c.name) || has(v.title))
                .map((v) => (
                  <li key={v.id}>
                    <a
                      href={componentHref({ name: c.name, variant: v.id })}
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
