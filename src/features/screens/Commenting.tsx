import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { CommentCard } from './CommentCard.tsx'
import { Composer } from './Composer.tsx'
import { FloatingWindow } from './FloatingWindow.tsx'
import { SidePanel } from './SidePanel.tsx'
import type { useMarking } from './useMarking.ts'

type Marking = ReturnType<typeof useMarking>

/** Another page than the one shown, where the comment in the making was begun and still goes. */
export interface Elsewhere {
  title: string
  /** What the comment says instead about the page shown. */
  input: object
}

type Props = Omit<Parameters<typeof SidePanel>[0], 'selected' | 'screen'> & {
  marking: Marking
  act: Act
  /** The page shown, as comments name it, to name the others in their cards. */
  screen: string
  /** Names the page a comment was begun on, if it is another one and still there. */
  elsewhere: (on: string) => Elsewhere | undefined
  /** What a new comment says, from what is on screen. */
  input: (from: object) => object
  component?: boolean
  newComponent?: boolean
  page?: boolean
}

/**
 * Commenting, the same on screens, specification, design and design system: a small window where
 * something was picked, and the side panel with all that was said.
 */
export function Commenting({ marking, elsewhere, input, component, newComponent, page, ...panel }: Props) {
  const { state, act, screen, onShow } = panel
  const { t } = useTranslation()
  const { notify } = useFeedback()
  const { reading, selected, writing, place, anchor } = marking
  const read = reading
    ? [...state.comments, ...state.componentComments, ...state.projectComponentComments].filter(
        (c: Comment) => panel.comments.some((mine) => mine.id === c.id) && reading.ids.includes(c.id),
      )
    : []

  // Nothing is left to read once its comments are removed.
  const gone = !!reading && !read.length
  useEffect(() => {
    if (gone) marking.close()
  }, [gone, marking])

  // A comment on the whole page belongs to the page it was begun on.
  const begun = !selected && writing.on
  const from = begun && begun !== place ? elsewhere(begun) : undefined

  const add = async () => {
    if ((await act('add_comment', input({ ...marking.input(), ...from?.input }))) === undefined) return
    marking.done()
    notify(t('notice.commentAdded'))
  }

  return (
    <>
      <SidePanel {...panel} selected={selected?.at.id} />
      {(marking.open || read.length > 0) && (
        <FloatingWindow anchorKey={anchor.key} rect={anchor.rect} point={anchor.point} onClose={marking.close}>
          {reading ? (
            <div className="floating-cards">
              {read.map((c) => (
                <CommentCard
                  key={c.id}
                  state={state}
                  page={screen}
                  act={act}
                  comment={c}
                  selected={false}
                  beside
                  missing={panel.missing.some((m) => m.split(', ').includes(c.id.slice(1)))}
                  onShow={onShow}
                />
              ))}
            </div>
          ) : (
            <Composer
              {...marking.composer}
              focusOn={anchor.key}
              selected={selected}
              component={component}
              newComponent={newComponent}
              page={page}
              place={place}
              missing={panel.missing}
              from={
                from && {
                  title: from.title,
                  onClear: () => marking.composer.onWriting({ ...writing, on: place }),
                }
              }
              onSubmit={() => void add()}
            />
          )}
        </FloatingWindow>
      )}
    </>
  )
}
