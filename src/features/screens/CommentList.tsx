import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { CommentCard } from './CommentCard.tsx'

interface Props {
  act: Act
  comments: Comment[]
  /** Numbers of markers whose element is not on screen. */
  missing?: string[]
  /** Said when there is none. */
  empty?: string
  selected?: string
  onShow: (comment: Comment) => void
}

export function CommentList({ act, comments, missing = [], empty, selected, onShow }: Props) {
  const { t } = useTranslation()
  return (
    <>
      <h2 title={t('screens.flow')}>{t('screens.comments')}</h2>
      {!comments.length && <p className="muted">{empty ?? t('screens.noComments')}</p>}
      {comments
        .toSorted((a, b) => Number(!!b.handled) - Number(!!a.handled))
        .map((c) => (
          <CommentCard
            key={c.id}
            act={act}
            comment={c}
            selected={c.elementId === selected}
            missing={c.status !== 'resolved' && missing.some((m) => m.split(', ').includes(c.id.slice(1)))}
            onShow={onShow}
          />
        ))}
    </>
  )
}
