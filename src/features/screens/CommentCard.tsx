import { useTranslation } from 'react-i18next'
import { useFeedback } from '../../components/feedback.ts'
import type { Comment, State } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { Folded } from '../../components/Folded.tsx'
import { Icon } from '../../components/Icon.tsx'
import type { ICONS } from '../../components/icons.ts'
import { shorten } from '../../components/text.ts'
import { isSheet, NONE_OWN, sheetLabel } from '../components/route.ts'
import { Tagged } from './Tagged.tsx'

interface Props {
  act: Act
  comment: Comment
  /** To name the screen or specification page the comment is on, when `page` is another. */
  state: Pick<State, 'map' | 'spec'>
  page?: string
  selected: boolean
  /** Its element is not on screen. */
  missing?: boolean
  /** Shown beside its element, which is framed: it does not say where it is. */
  beside?: boolean
  onShow: (comment: Comment) => void
}

export function CommentCard({ act, comment, selected, missing, beside, onShow, state: project, page }: Props) {
  const { t } = useTranslation()
  const { confirm } = useFeedback()
  const { id, status, state } = comment
  const elsewhere =
    !comment.component && comment.screen !== page
      ? (project.map.screens.find((s) => s.id === comment.screen)?.title ??
        project.spec.find((s) => s.file === comment.screen)?.title ??
        comment.screen)
      : ''
  // Waiting to be taken, taken, or to be seen in what was made.
  const shown = comment.implemented ? 'implemented' : status

  const button = (icon: keyof typeof ICONS, label: string, onClick: () => void) => (
    <button className="ghost icon" title={label} aria-label={label} onClick={onClick}>
      <Icon name={icon} />
    </button>
  )

  return (
    <article
      className={`comment ${shown}`}
      aria-current={selected ? 'true' : undefined}
      onClick={(e) => {
        // Buttons do their own thing.
        if (!(e.target as Element).closest('button')) onShow(comment)
      }}
    >
      <div className="row">
        <span className="badge">{id.slice(1)}</span>
        <span className={`chip ${shown}`}>{t(`status.${shown}` as 'status.open')}</span>
        {state !== 'default' &&
          state.split(' ').map((s) => (
            <span key={s} className="chip">
              {t(`state.${s}` as 'state.hover', s)}
            </span>
          ))}
        {comment.view && <span className="chip">{comment.view}</span>}
        {comment.step && <span className="chip">{t('guide.onStep')}</span>}
        {comment.variant && comment.variant !== 'default' && !comment.component?.startsWith('~') && (
          <span className="chip">{comment.variant}</span>
        )}
        <span className="actions">
          {/* Beside its element there is nothing to go and see. */}
          {!beside && button('show', t('screens.show'), () => onShow(comment))}
          {status === 'resolved' &&
            button('again', t('screens.reopen'), () => void act('update_comment_status', { id, status: 'open' }))}
          {button('remove', t('common.delete'), () => {
            void confirm(t('screens.confirmRemove'), t('common.delete')).then(
              (yes) => yes && act('delete_comment', { id }),
            )
          })}
        </span>
      </div>
      <Folded text={comment.comment}>
        <Tagged text={comment.comment} refs={comment.refs} />
      </Folded>
      {(!beside || missing) && (
        <p className="muted">
          {elsewhere && `${elsewhere} · `}
          {/* The column lists every component's comments, so each says which one it is about. */}
          {comment.component
            ? [
                isSheet(comment.component)
                  ? t(sheetLabel(comment.component))
                  : comment.component === NONE_OWN
                    ? t('components.from.project')
                    : comment.component,
                isSheet(comment.component) ? comment.key : comment.elementText && shorten(comment.elementText),
              ]
                .filter(Boolean)
                .join(' · ')
            : comment.whole
              ? t(comment.screen.startsWith('spec/') ? 'spec.onWhole' : 'screens.onWhole')
              : comment.elementText
                ? t('screens.on', { text: shorten(comment.elementText) })
                : t('screens.onElement')}
        </p>
      )}
      {missing && <p className="muted">{t('screens.notOnScreen')}</p>}
      {comment.selector && <p className="muted">{t('screens.inaccurate')}</p>}
    </article>
  )
}
