import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { stateQuery } from '../../../shared/state.ts'
import type { State } from '../../../shared/types.ts'
import { Preview, type PreviewMessage } from '../../components/Preview.tsx'
import { usePageRevision } from '../../components/usePageRevision.ts'
import { featurePath } from '../shell/screenLink.ts'

interface Props {
  state: State
  screen: string
  /** Opens a state by name, or the screen as it starts with an empty one. */
  onOpen: (name: string) => void
}

/** Files whose content the rendering of a page does not tell, only their name. */
const BINARY = /\.(png|jpe?g|gif|webp|avif|ico|svg|woff2?|ttf|otf)$/i

/** How one state rendered before and after. */
interface Prints {
  before?: string
  after?: string
  /** It shows an image or font whose content changed. */
  uses?: boolean
}

/** The screen as it starts and in each of its declared states, side by side on a phone. */
export function StateBoard({ state, screen, onOpen }: Props) {
  const { t } = useTranslation()
  const revision = usePageRevision(featurePath(screen), state.pageRevisions)
  const [prints, setPrints] = useState<{ of: number; states: Record<string, Prints> }>({ of: revision, states: {} })
  /** The states shown as they were. */
  const [flipped, setFlipped] = useState<Record<string, boolean>>({})
  if (prints.of !== revision) setPrints({ of: revision, states: {} })

  const last = state.prompts.findLast((p) => p.calls.some((c) => c.files || c.states))?.calls ?? []
  const elements = last.flatMap((c) => c.elements ?? [])
  const { files = {}, states: declared = {} } = state.lastChange ?? {}
  const made = files[featurePath(screen)] === false
  // What lies in another screen's folder shows nothing here.
  const touched = Object.keys(files).filter(
    (file) => !file.startsWith('features/') || file.startsWith(`features/${screen}/`),
  )
  const assets = touched.filter((file) => BINARY.test(file))
  const all = [{ name: '' }, ...(state.map.states?.[screen] ?? [])]

  const keep = (name: string, message: PreviewMessage, side: 'before' | 'after') => {
    if (message.type !== 'print') return
    setPrints((old) => ({
      of: old.of,
      states: {
        ...old.states,
        [name]: {
          ...old.states[name],
          [side]: message.print,
          ...(message.uses && { uses: true }),
        },
      },
    }))
  }

  return (
    <div className="state-board">
      {all.map((one) => {
        const label = one.name || t('screens.defaultState')
        const added = made || !!declared[screen]?.includes(one.name)
        const compared = !added && touched.length > 0
        const { before, after, uses } = prints.states[one.name] ?? {}
        const differs = before !== undefined && after !== undefined && (before !== after || !!uses)
        const changed = added || (compared && differs)
        const earlier = compared && changed && !!flipped[one.name]
        const shared = {
          path: featurePath(screen),
          revision,
          query: one.name ? stateQuery(one) : '',
          width: '390px',
          isolated: true,
        }
        return (
          <figure key={one.name} className={changed ? 'state-card changed' : 'state-card'}>
            <figcaption>
              {label}
              {changed && <span className="chip">{t('screens.stateChanged')}</span>}
            </figcaption>
            <div className={earlier ? 'state-thumb earlier' : 'state-thumb'}>
              <Preview
                {...shared}
                title={label}
                config={{ changed: elements, ...(compared && { print: assets }) }}
                onMessage={(message) => keep(one.name, message, 'after')}
              />
              {compared && (
                <Preview
                  {...shared}
                  before
                  title={`${label} ${t('screens.before')}`}
                  config={{ print: assets }}
                  onMessage={(message) => keep(one.name, message, 'before')}
                />
              )}
              <button aria-label={label} onClick={() => onOpen(one.name)} />
            </div>
            {compared && changed && (
              <button
                className={earlier ? 'flip primary' : 'flip ghost'}
                aria-pressed={earlier}
                onClick={() => setFlipped((old) => ({ ...old, [one.name]: !earlier }))}
              >
                {t('screens.before')}
              </button>
            )}
          </figure>
        )
      })}
    </div>
  )
}
