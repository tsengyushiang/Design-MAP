import { useTranslation } from 'react-i18next'
import type { Interaction } from '../../../shared/types.ts'
import { triggerText } from '../shell/interactionText.ts'

interface Props {
  link: Interaction
  x: number
  y: number
  /** 'away' or nothing, like its arrow. */
  state: string
  onHover: (on: boolean) => void
  onOpen: () => void
}

export function MapLabel({ link, x, y, state, onHover, onOpen }: Props) {
  const { t } = useTranslation()

  return (
    <button
      className={`map-label ${state}`}
      style={{ left: x, top: y }}
      onClick={onOpen}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
    >
      {triggerText(t, link)}
    </button>
  )
}
