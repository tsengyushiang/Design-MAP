import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useActivity } from '../../api/useActivity.ts'
import { Icon } from '../../components/Icon.tsx'
import { Activity } from './Activity.tsx'
import { HandOff, useUnnoticed } from './HandOff.tsx'

type Props = Omit<Parameters<typeof Activity>[0], 'end' | 'children'> & {
  /** What the button to copy comments takes. */
  handOff: Parameters<typeof HandOff>[0]['comments']
  /** Shown first, and open until a person closes it. */
  hint?: ReactNode
}

const KEY = 'design-map.panel'

/** The newest thing an agent did that was in sight, per project and for the design system. */
const seen = new Map<string, string>()

/** Everything about comments and agents, beside the page. Closed, its button still tells. */
export function SidePanel({ handOff, hint, ...activity }: Props) {
  const { state, comments, shared } = activity
  const { t } = useTranslation()
  const [choice, setChoice] = useState(() => localStorage.getItem(KEY))
  const open = choice ? choice === 'open' : !!hint
  const toggle = () => {
    const next = open ? 'closed' : 'open'
    localStorage.setItem(KEY, next)
    setChoice(next)
  }

  const prompts = shared ? state.systemPrompts : state.prompts
  const { call, failed, done, busy, waiting } = useActivity(prompts, shared ? state.systemFailure : state.failure)
  const unnoticed = useUnnoticed(handOff)
  const about = shared ? '~system' : (state.path ?? '')
  const latest = (failed ?? call)?.time ?? ''
  if (open || !seen.has(about)) seen.set(about, latest)
  const news = latest > (seen.get(about) ?? '')
  const count = comments.filter((c) => !c.implemented).length

  if (open) {
    const hide = (
      <button className="ghost icon" title={t('panel.hide')} aria-label={t('panel.hide')} onClick={toggle}>
        <Icon name="collapse" />
      </button>
    )
    return (
      <aside>
        <Activity {...activity} end={hide}>
          {hint}
        </Activity>
        <HandOff act={activity.act} comments={handOff} project={state.name} />
      </aside>
    )
  }

  const status = failed ? 'failed' : busy ? 'busy' : done && news ? 'done' : waiting ? 'waiting' : news ? 'news' : ''
  const told = [
    t('panel.show'),
    count > 0 && t('screens.unresolvedCount', { count }),
    status === 'failed' && t('panel.failed'),
    status === 'busy' && t('live.working'),
    status === 'done' && t('live.done'),
    news && t('panel.news'),
    unnoticed > 0 && t('handOff.unnoticed', { count: unnoticed }),
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <aside className="rail">
      <button className="ghost" title={told} aria-label={told} onClick={toggle}>
        <Icon name="comments" />
        {count > 0 && <span className={unnoticed > 0 ? 'badge late' : 'badge'}>{count}</span>}
        {status && (
          <span className={`live-dot ${status}`}>
            <span className="pulse" />
          </span>
        )}
      </button>
    </aside>
  )
}
