import { useTranslation } from 'react-i18next'
import type { Token } from '../../../shared/types.ts'
import { Specimen } from './Specimen.tsx'
import { groupTokens } from './groups.ts'

/** Every token as it looks, with when to use it. */
export function TokenSheet({ tokens, revision }: { tokens: Token[]; revision: number }) {
  const { t } = useTranslation()

  return (
    <div className="sheet">
      {/* Gives the specimens the system's variables and uploaded fonts. */}
      <link rel="stylesheet" href={`/preview/~system/styles/tokens.css?revision=${revision}`} />
      {groupTokens(tokens).map(([kind, group]) => (
        <section key={kind}>
          <h2>{t(`tokens.kinds.${kind}`)}</h2>
          <ul>
            {group.map((token) => (
              <li key={token.name}>
                <Specimen kind={kind} name={token.name} />
                <div>
                  <b>{token.name}</b> <code>{token.value}</code>
                  <p className="muted">{token.description ?? t('tokens.noDescription')}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
