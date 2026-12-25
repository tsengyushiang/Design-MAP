import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../../components/Icon.tsx'
import { Preview, type PreviewMessage } from '../../components/Preview.tsx'
import { DeviceBar } from './DeviceBar.tsx'
import type { Mode } from './types.ts'

interface Props {
  /** The page shown, inside the project, or the design system with version "system". */
  path: string
  version?: 'system'
  query?: string
  revision: number
  /** Grows when a person, or a comment, asks for the page to start over. */
  reload?: number
  width: string
  mode: Mode
  frozen: boolean
  config: object
  /** The page can only be used and reloaded. */
  viewOnly?: boolean
  /** Steps of the screen, and whether to frame their elements. */
  stepCount?: number
  marked?: boolean
  onMarked?: (marked: boolean) => void
  /** Copies of components on the screen, and whether to tag them. */
  componentCount?: number
  tagged?: boolean
  onTagged?: (tagged: boolean) => void
  /** Elements of the screen that start hidden, and whether to show them. */
  hiddenCount?: number
  reveal?: boolean
  onReveal?: (reveal: boolean) => void
  /** Shown above the preview. */
  notice?: ReactNode
  /** Shown below the preview. */
  children?: ReactNode
  onWidth: (width: string) => void
  onMode: (mode: Mode) => void
  onFreeze: (freeze: boolean) => void
  onReload: () => void
  onMessage: (message: PreviewMessage) => void
}

export function Stage(props: Props) {
  const { width, mode, frozen, hiddenCount = 0 } = props
  const { t } = useTranslation()
  return (
    <section className="stage">
      {props.notice}
      <DeviceBar width={width} onWidth={props.onWidth} />
      <div className={frozen ? 'canvas is-frozen' : 'canvas'}>
        <Preview
          path={props.path}
          version={props.version}
          query={props.query}
          revision={props.revision}
          reload={props.reload}
          width={width}
          title={t('screens.preview')}
          config={props.config}
          onMessage={props.onMessage}
        />
        {frozen && (
          <span className="chip frozen frozen-badge" role="status">
            <Icon name="snowflake" /> {t('screens.frozen')}
          </span>
        )}
        <div className="float-tools" role="toolbar">
          {!props.viewOnly && (
            <>
              <button
                className={mode === 'comment' ? 'primary' : 'ghost'}
                aria-pressed={mode === 'comment'}
                title={t('screens.annotateKey')}
                onClick={() => props.onMode(mode === 'comment' ? 'preview' : 'comment')}
              >
                <Icon name="pencil" /> {t('screens.commentMode')}
              </button>
              <button
                className={frozen ? 'primary' : 'ghost'}
                aria-pressed={frozen}
                title={t('screens.freezeKey')}
                onClick={() => props.onFreeze(!frozen)}
              >
                <Icon name="snowflake" /> {t('screens.freeze')}
              </button>
            </>
          )}
          {!!props.stepCount && (
            <button
              className={props.marked ? 'primary' : 'ghost'}
              aria-pressed={props.marked}
              onClick={() => props.onMarked?.(!props.marked)}
            >
              <Icon name="target" /> {t('screens.markSteps', { count: props.stepCount })}
            </button>
          )}
          {!!props.componentCount && (
            <button
              className={props.tagged ? 'primary' : 'ghost'}
              aria-pressed={props.tagged}
              onClick={() => props.onTagged?.(!props.tagged)}
            >
              <Icon name="blocks" /> {t('screens.markComponents', { count: props.componentCount })}
            </button>
          )}
          <button className="ghost" onClick={props.onReload}>
            <Icon name="reload" /> {t('screens.reload')}
          </button>
          {hiddenCount > 0 && (
            <label className="row">
              <input type="checkbox" checked={props.reveal} onChange={(e) => props.onReveal?.(e.target.checked)} />
              {t('screens.revealHidden', { count: hiddenCount })}
            </label>
          )}
        </div>
      </div>
      {props.children}
    </section>
  )
}
