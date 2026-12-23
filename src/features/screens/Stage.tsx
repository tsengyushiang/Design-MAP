import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Preview, type PreviewMessage } from '../../components/Preview.tsx'
import { DeviceBar } from './DeviceBar.tsx'
import type { Mode } from './types.ts'

interface Props {
  screen: string
  modal: string
  revision: number
  width: string
  mode: Mode
  config: object
  modalConfig: object
  /** Blocks of what is shown that start hidden, and whether to show them. */
  hiddenCount: number
  reveal: boolean
  onReveal: (reveal: boolean) => void
  /** Shown above the preview. */
  notice?: ReactNode
  onWidth: (width: string) => void
  onMode: (mode: Mode) => void
  onCloseModal: () => void
  onMessage: (from: string) => (message: PreviewMessage) => void
}

export function Stage(props: Props) {
  const { screen, modal, width, mode, onMessage } = props
  const { t } = useTranslation()
  const [reload, setReload] = useState(0)
  const revision = props.revision + reload

  return (
    <section className="stage">
      {props.notice}
      <DeviceBar width={width} onWidth={props.onWidth} />
      <p className="muted mode-hint">{t(mode === 'comment' ? 'screens.commentModeHint' : 'screens.previewModeHint')}</p>
      <div className="canvas">
        <Preview
          screen={screen}
          revision={revision}
          width={width}
          title={t('screens.preview')}
          config={props.config}
          onMessage={onMessage(screen)}
        />
        {modal && (
          <div className="overlay">
            <button onClick={props.onCloseModal}>{t('common.close')}</button>
            <Preview
              screen={modal}
              title={t('screens.modal')}
              revision={revision}
              config={props.modalConfig}
              onMessage={onMessage(modal)}
            />
          </div>
        )}
        <div className="float-tools" role="toolbar">
          <button
            className={mode === 'comment' ? 'primary' : 'ghost'}
            aria-pressed={mode === 'comment'}
            title={t('screens.annotateKey')}
            onClick={() => props.onMode(mode === 'comment' ? 'preview' : 'comment')}
          >
            ✎ {t('screens.commentMode')} (C)
          </button>
          <button
            className="ghost"
            onClick={() => {
              setReload((n) => n + 1)
              props.onCloseModal()
            }}
          >
            ↻ {t('screens.reload')}
          </button>
          {props.hiddenCount > 0 && (
            <label className="row">
              <input type="checkbox" checked={props.reveal} onChange={(e) => props.onReveal(e.target.checked)} />
              {t('region.reveal', { count: props.hiddenCount })}
            </label>
          )}
        </div>
      </div>
    </section>
  )
}
