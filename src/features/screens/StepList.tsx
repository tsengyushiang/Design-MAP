import { useTranslation } from 'react-i18next'
import { Icon } from '../../components/Icon.tsx'
import type { Interaction } from '../../../shared/types.ts'
import { shorten } from '../../components/text.ts'
import { elementKind } from './types.ts'

interface Props {
  steps: Interaction[]
  /** The screen whose steps are listed. */
  screen: string
  selected: string
  /** Steps whose element cannot be seen on the screen as it is. */
  unseen: string[]
  /** Unresolved comments per step. */
  comments: Map<string, number>
  onSelect: (step: Interaction) => void
  onComment: (step: Interaction) => void
}

/** What a step asks to be done, in words. */
export function useStepText() {
  const { t } = useTranslation()
  return (step: Interaction) => {
    const name = step.elementText
      ? t('screens.quoted', { text: shorten(step.elementText, 20) })
      : step.key || t(`element.${elementKind(step.elementTag ?? '')}`)
    return {
      // Chinese puts no space beside 「」.
      action: t(`trigger.${step.trigger}`, { name, key: step.keyName ?? '' }).replace(/ ?(「.*」) ?/, '$1'),
      expected: step.description || (step.type === 'navigate' ? t('guide.opens', { screen: step.to }) : ''),
    }
  }
}

/** The usage guide of one screen, under its name, in order. A hollow mark: not on the screen yet. */
export function StepList({ steps, screen, selected, unseen, comments, onSelect, onComment }: Props) {
  const { t } = useTranslation()
  const words = useStepText()
  const own = steps.filter((s) => s.from === screen)
  if (!own.length) return steps.length ? null : <p className="muted steps-empty">{t('guide.empty')}</p>

  return (
    <ol className="guide">
      {own.map((step) => (
        <li
          key={step.id}
          className={unseen.includes(step.id) ? 'unseen' : undefined}
          aria-current={step.id === selected ? 'step' : undefined}
        >
          <div className="guide-row">
            <button
              className="ghost guide-action"
              title={unseen.includes(step.id) ? t('guide.unseen') : undefined}
              onClick={() => onSelect(step)}
            >
              <span aria-hidden="true">{unseen.includes(step.id) ? '○' : '●'}</span> {words(step).action}
            </button>
            <button className="ghost" title={t('guide.comment')} onClick={() => onComment(step)}>
              <Icon name="pencil" />
              {!!comments.get(step.id) && <span className="badge">{comments.get(step.id)}</span>}
            </button>
          </div>
          {step.broken && <p className="broken">⚠ {t('guide.broken')}</p>}
          {step.id === selected && unseen.includes(step.id) && <p className="hint">{t('guide.notShown')}</p>}
        </li>
      ))}
    </ol>
  )
}
