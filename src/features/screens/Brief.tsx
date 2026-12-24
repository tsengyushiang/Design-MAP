import { useTranslation } from 'react-i18next'
import type { PageProps } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { useDraft } from '../../components/useDraft.ts'

/** What the product is and what was decided, for whoever picks the project up. */
export function Brief({ state, act }: Pick<PageProps, 'state' | 'act'>) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  const [draft, setDraft] = useDraft(`${state.path}\0brief`, state.brief)

  const save = async () => {
    if (!draft || (await act('update_brief', { brief: draft.text })) === undefined) return
    setDraft(null)
    notify(t('notice.saved', { file: t('context.brief') }))
  }

  return (
    <div className="brief">
      {draft && draft.base !== state.brief && <p className="muted">{t('context.changed')}</p>}
      <textarea
        rows={16}
        aria-label={t('context.brief')}
        placeholder={t('context.placeholder')}
        value={draft?.text ?? state.brief}
        onChange={(e) =>
          setDraft(e.target.value === state.brief ? null : { text: e.target.value, base: draft?.base ?? state.brief })
        }
      />
      {draft && (
        <div className="row">
          <button className="primary" onClick={save}>
            {t('common.save')}
          </button>
          <button onClick={() => setDraft(null)}>{t('common.revert')}</button>
        </div>
      )}
    </div>
  )
}
