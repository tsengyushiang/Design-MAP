import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Act } from '../api/types.ts'
import { useFeedback } from './feedback.ts'
import { useDraft } from './useDraft.ts'

interface Props {
  act: Act
  action: string
  file: string
  label: string
  value: string
  hint: string
  children?: ReactNode
}

/**
 * Edits a YAML file of the design system. Changes made elsewhere show up while nothing is being typed.
 * Otherwise the user chooses which version to keep.
 */
export function YamlEditor({ act, action, file, label, value, hint, children }: Props) {
  const { t } = useTranslation()
  const { notify, clearError } = useFeedback()
  const [draft, setDraft] = useDraft(`system\0${file}`, value)
  const conflict = draft !== null && draft.base !== value
  const canSave = draft !== null && !conflict

  const save = async () => {
    if (!canSave || !window.confirm(t('system.confirmSave'))) return
    if ((await act(action, { yaml: draft.text })) === undefined) return
    setDraft(null)
    notify(t('notice.saved', { file }))
  }

  const revert = () => {
    setDraft(null)
    clearError()
  }

  return (
    <div className="editor">
      <div className="row">
        <b>{file}</b>
        <button className="primary" disabled={!canSave} onClick={save}>
          {t('common.save')}
        </button>
        <button disabled={!draft} onClick={revert}>
          {t('common.revert')}
        </button>
        {draft && <span className="muted">{t('editor.unsaved')}</span>}
      </div>
      <details className="muted">
        <summary>{t('editor.how')}</summary>
        {hint}
      </details>
      {conflict && (
        <div className="conflict" role="alert">
          <p>{t('editor.conflict')}</p>
          <button onClick={revert}>{t('editor.useTheirs')}</button>
          <button onClick={() => setDraft({ ...draft, base: value })}>{t('editor.keepMine')}</button>
        </div>
      )}
      <textarea
        aria-label={label}
        spellCheck={false}
        value={draft?.text ?? value}
        onChange={(e) =>
          setDraft(e.target.value === value ? null : { text: e.target.value, base: draft?.base ?? value })
        }
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 's') {
            e.preventDefault()
            void save()
          }
        }}
      />
      {children}
    </div>
  )
}
