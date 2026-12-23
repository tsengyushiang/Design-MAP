import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'

interface Props {
  act: Act
  /** Comments of all screens. */
  comments: Comment[]
}

interface Result {
  prompt: string
  count: number
  copied: boolean
  /** The comments had been sent before. */
  again: boolean
}

const copyText = (text: string) =>
  Promise.resolve()
    .then(() => navigator.clipboard.writeText(text))
    .then(
      () => true,
      () => false,
    )

/** Gives the open comments to the agent as text to paste, or the sent ones once more. */
export function HandOff({ act, comments }: Props) {
  const { t } = useTranslation()
  const [result, setResult] = useState<Result | null>(null)
  // What the agent has already worked on is waiting for the user, not for the agent.
  const waiting = comments.filter((c) => !c.handled)
  const open = waiting.filter((c) => c.status === 'open')
  const sent = waiting.filter((c) => c.status === 'sent')
  const again = !open.length && sent.length > 0

  const handOff = async () => {
    const chosen = again ? sent : open
    const prompt = await act<string>('get_prompt', { ids: chosen.map((c) => c.id) })
    if (prompt) setResult({ prompt, count: chosen.length, again, copied: await copyText(prompt) })
  }

  const message = ({ copied, again }: Result) => {
    if (!copied) return again ? 'handOff.notCopiedAgain' : 'handOff.notCopied'
    return again ? 'handOff.copiedAgain' : 'handOff.copied'
  }

  return (
    <div className="handoff">
      {result && (
        <div className="success" role="status">
          <p>{t(message(result), { count: result.count })}</p>
          <details open={!result.copied}>
            <summary>{t('handOff.showPrompt')}</summary>
            <textarea aria-label={t('handOff.prompt')} readOnly rows={6} value={result.prompt} />
          </details>
          <button onClick={async () => setResult({ ...result, copied: await copyText(result.prompt) })}>
            {t('handOff.again')}
          </button>
          <button className="ghost" onClick={() => setResult(null)}>
            {t('common.close')}
          </button>
        </div>
      )}
      <button className="primary wide" disabled={!open.length && !sent.length} onClick={handOff}>
        {again && t('handOff.copySent', { count: sent.length })}
        {open.length > 0 && t('handOff.copy', { count: open.length })}
        {!again && !open.length && t('handOff.nothing')}
      </button>
    </div>
  )
}
