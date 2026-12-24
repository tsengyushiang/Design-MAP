import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { CommentCard } from './CommentCard.tsx'

interface Props {
  act: Act
  /** Comments not submitted yet, of all screens. */
  comments: Comment[]
  missing: string[]
  screen: string
  selected?: string
  onShow: (comment: Comment) => void
}

/** What is still under review, apart from what agents can already take. */
export function Drafts({ act, comments, missing, screen, selected, onShow }: Props) {
  const { t } = useTranslation()
  if (!comments.length) return null
  return (
    <section className="drafts">
      <p className="muted">{t('handOff.review', { count: comments.length })}</p>
      {comments.map((c) => (
        <CommentCard
          key={c.id}
          act={act}
          comment={c}
          selected={c.screen === screen && c.elementId === selected}
          missing={c.screen === screen && missing.some((m) => m.split(', ').includes(c.id.slice(1)))}
          onShow={onShow}
        />
      ))}
    </section>
  )
}
