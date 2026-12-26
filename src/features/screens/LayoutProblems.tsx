import { useTranslation } from 'react-i18next'
import type { LayoutProblem } from '../../../shared/types.ts'

interface Props {
  problems: LayoutProblem[]
  /** Shows the screen in a state: '' is as it starts. */
  onShow: (state: string) => void
}

/** What measuring told of this screen as it is now, each with the states it shows in. */
export function LayoutProblems({ problems, onShow }: Props) {
  const { t } = useTranslation()
  if (!problems.length) return null
  const say = (code: string, params?: object) => String(t(`layout.${code}` as 'layout.mark', params as never))
  const sentence = ({ code, params, from }: LayoutProblem) =>
    say(code, {
      ...params,
      ...('box' in params && { box: params.box || say('thePage') }),
      ...('kind' in params && { kind: say(`kind-${params.kind}`) }),
    }) + (from ? say('from', { element: from }) : '')
  return (
    <details className="violations layout-problems">
      <summary>{t('layout.title', { count: problems.length })}</summary>
      <ul>
        {problems.map((problem, i) => (
          <li key={i}>
            {sentence(problem)}
            {problem.states.map((name) => (
              <button key={name} className="chip in-state" onClick={() => onShow(name)}>
                {name || t('screens.defaultState')}
              </button>
            ))}
          </li>
        ))}
      </ul>
    </details>
  )
}
