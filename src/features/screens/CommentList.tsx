import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { CommentCard } from './CommentCard.tsx'

interface Props {
  act: Act
  comments: Comment[]
  selected?: string
  onShow: (comment: Comment) => void
}

export function CommentList({ act, comments, selected, onShow }: Props) {
  const { t } = useTranslation()
  return (
    <>
      <h2>{t('screens.comments')}</h2>
      <p className="muted">{t('screens.flow')}</p>
      {!comments.length && <p className="muted">{t('screens.noComments')}</p>}
      {comments
        .toSorted((a, b) => Number(!!b.handled) - Number(!!a.handled))
        .map((c) => (
          <CommentCard key={c.id} act={act} comment={c} selected={c.elementId === selected} onShow={onShow} />
        ))}
    </>
  )
}
