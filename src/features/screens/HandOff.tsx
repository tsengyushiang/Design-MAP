import { useState } from 'react'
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

/**
 * Comments stay under review until they are submitted here; only then can an agent take them,
 * on its own through MCP or as text pasted to it.
 */
export function HandOff({ act, comments, project }: Props) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  /** Text that could not be copied, to be copied by hand. */
  const [shown, setShown] = useState('')
  const drafts = comments.filter((c) => c.status === 'draft')
  // What the agent has already worked on is waiting for the user, not for the agent.
  const waiting = comments.filter((c) => !c.handled && c.status === 'open')

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setShown('')
      notify(t('handOff.copied'))
    } catch {
      setShown(text)
    }
  }

  const submit = async () => {
    if ((await act('submit_comments', { ids: drafts.map((c) => c.id) })) !== undefined) {
      notify(t('handOff.submitted', { count: drafts.length }))
    }
  }

  const copyPrompt = async () => {
    const prompt = await act<string>('get_prompt', { ids: waiting.map((c) => c.id) })
    if (prompt) await copy(prompt)
  }

  return (
    <div className="handoff">
      {shown && <textarea aria-label={t('handOff.prompt')} readOnly rows={6} value={shown} />}
      {drafts.length > 0 && (
        <button className="primary wide" onClick={submit}>
          {t('handOff.submit', { count: drafts.length })}
        </button>
      )}
      {waiting.length > 0 && <p className="muted">{t('handOff.waiting', { count: waiting.length })}</p>}
      <div className="row">
        {waiting.length > 0 && (
          <button className="ghost" onClick={copyPrompt}>
            {t('handOff.copyPrompt')}
          </button>
        )}
        <button className="ghost" title={t('handOff.loopHint')} onClick={() => copy(t('handOff.loop', { project }))}>
          {t('handOff.copyLoop')}
        </button>
      </div>
    </div>
  )
}
