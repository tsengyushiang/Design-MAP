import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { Menu } from '../../components/Menu.tsx'
import { shorten } from '../../components/text.ts'
import { ask } from './types.ts'

interface Props {
  act: Act
  comment: Comment
  selected: boolean
  /** Its element is not on screen. */
  missing?: boolean
  onShow: (comment: Comment) => void
}

export function CommentCard({ act, comment, selected, missing, onShow }: Props) {
  const { t } = useTranslation()
  const { id, status, state, handled } = comment
  const resolved = status === 'resolved'
  const { notify } = useFeedback()

  const reject = async () => {
    if ((await act('update_comment_status', { id, status: 'open' })) !== undefined) notify(t('notice.sendAgain'))
  }

  const edit = () => {
    const next = ask(t('screens.editComment'), comment.comment)
    if (next) void act('update_comment', { id, comment: next })
  }

  return (
    <article
      className={`comment ${status}`}
      aria-current={selected ? 'true' : undefined}
      onClick={(e) => {
        // Buttons and the menu do their own thing.
        if (!(e.target as Element).closest('button, details')) onShow(comment)
      }}
    >
      <div className="row">
        <span className="badge">{id.slice(1)}</span>
        {handled ? (
          <span className="chip handled">{t('screens.handled')}</span>
        ) : (
          <span className={`chip ${status}`}>{t(`status.${status}` as 'status.open')}</span>
        )}
        {state !== 'default' &&
          state.split(' ').map((s) => (
            <span key={s} className="chip">
              {t(`state.${s}` as 'state.hover', s)}
            </span>
          ))}
        {comment.step && <span className="chip">{t('guide.onStep')}</span>}
        {comment.variant && <span className="chip">{comment.variant}</span>}
      </div>
      <p>{comment.comment}</p>
      <p className="muted">
        {comment.whole
          ? t('screens.onWhole')
          : comment.elementText
            ? t('screens.on', { text: shorten(comment.elementText) })
            : t('screens.onElement')}
      </p>
      {missing && <p className="muted">{t('screens.notOnScreen')}</p>}
      {comment.selector && <p className="muted">{t('screens.inaccurate')}</p>}
      <div className="row">
        <button className="ghost" onClick={() => onShow(comment)}>
          {t('screens.show')}
        </button>
        <button
          className={handled ? 'primary' : undefined}
          onClick={() => act('update_comment_status', { id, status: resolved ? 'open' : 'resolved' })}
        >
          {t(resolved ? 'screens.reopen' : 'screens.resolve')}
        </button>
        {handled && <button onClick={reject}>{t('screens.reject')}</button>}
        <Menu label="⋯" title={t('common.more')}>
          <button className="item" onClick={edit}>
            {t('common.edit')}
          </button>
          <button className="item danger" onClick={() => act('delete_comment', { id })}>
            {t('common.delete')}
          </button>
        </Menu>
      </div>
    </article>
  )
}
