import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../../components/Icon.tsx'
import { Preview, type PreviewMessage } from '../../components/Preview.tsx'
import { DeviceButtons } from './DeviceButtons.tsx'
import type { Mode } from './types.ts'
import { ViewToggles, type States } from './ViewToggles.tsx'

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
  /** Opens a comment on the whole page. */
  onCompose: () => void
  /** Further tools, first in the toolbar. */
  tools?: ReactNode
  /** Steps of the screen, and whether to frame their elements. */
  stepCount?: number
  marked?: boolean
  onMarked?: (marked: boolean) => void
  /** Copies of components on the screen, and whether to tag them. */
  componentCount?: number
  tagged?: boolean
  onTagged?: (tagged: boolean) => void
  /** Declared states of the screen, and which of them shows. */
  states?: States
  /** Shown in place of the preview and its tools. */
  board?: ReactNode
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
  const { width, mode, frozen } = props
  const { t } = useTranslation()
  return (
    <section className="stage">
      {props.notice}
      <div className="view-row">
        <DeviceButtons width={width} onWidth={props.onWidth} />
        <ViewToggles
          steps={{ count: props.stepCount ?? 0, on: !!props.marked, onChange: (on) => props.onMarked?.(on) }}
          components={{ count: props.componentCount ?? 0, on: !!props.tagged, onChange: (on) => props.onTagged?.(on) }}
          states={props.states}
        />
      </div>
      {props.board ?? (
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
            {props.tools}
            {!props.viewOnly && (
              <>
                <button
                  className={mode === 'comment' ? 'primary' : 'ghost'}
                  aria-pressed={mode === 'comment'}
                  title={t('screens.annotateKey')}
                  aria-keyshortcuts="C"
                  onClick={() => props.onMode(mode === 'comment' ? 'preview' : 'comment')}
                >
                  <Icon name="pencil" /> {t('screens.commentMode')} <kbd aria-hidden="true">C</kbd>
                </button>
                <button
                  className={frozen ? 'primary' : 'ghost'}
                  aria-pressed={frozen}
                  title={t('screens.freezeKey')}
                  aria-keyshortcuts="F F2"
                  onClick={() => props.onFreeze(!frozen)}
                >
                  <Icon name="snowflake" /> {t('screens.freeze')} <kbd aria-hidden="true">F</kbd>
                </button>
                <button className="ghost comment-page" onClick={props.onCompose}>
                  <Icon name="comments" /> {t('screens.commentPage')}
                </button>
              </>
            )}
            <button className="ghost" onClick={props.onReload}>
              <Icon name="reload" /> {t('screens.reload')}
            </button>
          </div>
        </div>
      )}
      {props.children}
    </section>
  )
}
