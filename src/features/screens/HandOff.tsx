import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'

interface Props {
  act: Act
  /** Comments of all screens. */
  comments: Comment[]
  /** Name of the open project. */
  project: string
}

/** After this long no agent is looking by itself: the person has to ask one. */
const UNNOTICED = 60_000

/** How many comments have waited so long that no agent will find them by itself. */
export function useUnnoticed(comments: Comment[]) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(timer)
  }, [])
  return comments.filter((c) => c.status === 'open' && now - Date.parse(c.time ?? '') > UNNOTICED).length
}

/** How comments no agent has taken yet reach one: on its own through MCP, or as text pasted to it. */
export function HandOff({ act, comments, project }: Props) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  /** Text that could not be copied, to be copied by hand. */
  const [shown, setShown] = useState('')
  const waiting = comments.filter((c) => c.status === 'open')
  const unnoticed = useUnnoticed(comments)

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setShown('')
      notify(t('handOff.copied'))
    } catch {
      setShown(text)
    }
  }

  const copyPrompt = async () => {
    const prompt = await act<string>('get_prompt', { ids: waiting.map((c) => c.id) })
    if (prompt) await copy(prompt)
  }

  return (
    <div className="handoff">
      {shown && <textarea aria-label={t('handOff.prompt')} readOnly rows={6} value={shown} />}
      {unnoticed > 0 && (
        <p className="unnoticed" role="status">
          {t('handOff.unnoticed', { count: unnoticed })}
        </p>
      )}
      <div className="row">
        {waiting.length > 0 && <button onClick={copyPrompt}>{t('handOff.copyPrompt')}</button>}
        <button title={t('handOff.loopHint')} onClick={() => copy(t('handOff.loop', { project }))}>
          {t('handOff.copyLoop')}
        </button>
      </div>
    </div>
  )
}
