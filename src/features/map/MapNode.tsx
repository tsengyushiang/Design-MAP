import { useTranslation } from 'react-i18next'
import type { Screen } from '../../../shared/types.ts'
import { Preview } from '../../components/Preview.tsx'
import { NODE, type Box } from './layout.ts'

// These match the styles of .map-node.
const SCALE = 0.2
const BORDER = 2
const NAME_HEIGHT = 28

interface Props {
  screen: Screen
  start: boolean
  x: number
  y: number
  revision: number
  dim: boolean
  /** Elements to outline as triggers. */
  triggers: string[]
  /** Clicks on this screen that change blocks on it. */
  changes: number
  /** Shows the screen on the Screens page. */
  onOpen: () => void
  onHover: (on: boolean) => void
  /** Where the clickable elements are within this node, by element ID. */
  onPlaces: (places: Record<string, Box>) => void
}

/** A screen as it looks, scaled down. */
export function MapNode({ screen, start, x, y, revision, dim, triggers, changes, onOpen, onHover, onPlaces }: Props) {
  const { t } = useTranslation()
  return (
    <div
      className={`map-node kind-${screen.kind}${dim ? ' dim' : ''}`}
      style={{ left: x, top: y, width: NODE.width, height: NODE.height }}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
    >
      <span className="map-name">
        <b>{screen.id}</b>
        {screen.kind === 'modal' && <span className="muted">{t('kind.modal')}</span>}
        {start && <span className="chip">{t('map.start')}</span>}
        {changes > 0 && (
          <span className="badge" title={t('map.changes', { count: changes })}>
            {changes}
          </span>
        )}
      </span>
      <span className="map-thumb">
        <Preview
          screen={screen.id}
          revision={revision}
          width="1200px"
          title={screen.id}
          config={{ mode: 'comment', thumbnail: true, linked: triggers }}
          onMessage={(message) => {
            if (message.type !== 'boxes') return
            const places = message.boxes.map(({ id, x, y, width, height }) => [
              id,
              {
                x: BORDER + x * SCALE,
                y: BORDER + NAME_HEIGHT + y * SCALE,
                width: width * SCALE,
                height: height * SCALE,
              },
            ])
            onPlaces(Object.fromEntries(places))
          }}
        />
      </span>
      <button className="map-hit" aria-label={screen.id} title={t('map.open', { name: screen.id })} onClick={onOpen} />
    </div>
  )
}
