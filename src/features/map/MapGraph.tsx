import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SiteMap } from '../../../shared/types.ts'
import { groupByTrigger } from '../shell/interactionText.ts'
import { screenHref } from '../shell/screenLink.ts'
import { layout, type Box } from './layout.ts'
import { MapLabel } from './MapLabel.tsx'
import { MapNode } from './MapNode.tsx'
import { useZoom } from './useZoom.ts'

interface Props {
  map: SiteMap
  revision: number
}

/** The screens with an arrow for every click that leads elsewhere, scaled to fit the width. */
export function MapGraph({ map, revision }: Props) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const { screens, interactions, start } = map
  // Where the clickable elements are, as each thumbnail reports them.
  const [places, setPlaces] = useState<Record<string, Record<string, Box>>>({})
  const boxes = new Map(
    interactions.flatMap((i) => {
      const box = places[i.from]?.[i.element]
      return box ? [[i.id, box] as const] : []
    }),
  )
  const graph = layout(
    screens.map((s) => s.id),
    interactions.filter((i) => !i.targets),
    start,
    boxes,
  )
  // What the pointer is on: a screen, or one arrow. Only what belongs to it stays.
  const [hover, setHover] = useState<{ screen: string } | { edge: string } | null>(null)
  const over = hover && 'edge' in hover ? graph.edges.find((e) => e.id === hover.edge) : undefined
  const related = (edge: { id: string; from: string; to: string }) =>
    !hover || ('screen' in hover ? edge.from === hover.screen || edge.to === hover.screen : edge.id === hover.edge)
  const relatedScreen = (id: string) =>
    !hover ||
    ('screen' in hover
      ? id === hover.screen || graph.edges.some((e) => related(e) && (e.from === id || e.to === id))
      : id === over?.from || id === over?.to)
  const edgeClass = (edge: { id: string; from: string; to: string }) => (related(edge) ? '' : 'away')
  const { zoom, zoomIn, zoomOut, fit } = useZoom(box, graph.width)

  return (
    <div className="map-scroll" ref={box}>
      <div className="map-tools row">
        <button aria-label={t('map.zoomOut')} title={t('map.zoomOut')} onClick={zoomOut}>
          −
        </button>
        <button title={t('map.fit')} onClick={fit}>
          {Math.round(zoom * 100)}%
        </button>
        <button aria-label={t('map.zoomIn')} title={t('map.zoomIn')} onClick={zoomIn}>
          +
        </button>
        {!interactions.length && <span className="muted">{t('map.empty')}</span>}
      </div>
      <div
        className="map-canvas"
        role="group"
        aria-label={t('map.graph')}
        style={{ width: graph.width, height: graph.height, zoom }}
      >
        <svg width={graph.width} height={graph.height} aria-hidden="true">
          <defs>
            <marker
              id="arrow"
              viewBox="0 0 10 10"
              refX="10"
              refY="5"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path d="M0 0 10 5 0 10z" />
            </marker>
          </defs>
          {graph.edges.map((edge) => (
            <g key={edge.id} className={edgeClass(edge)}>
              <path className="link" markerEnd="url(#arrow)" d={edge.path} />
              <circle className="link-start" cx={edge.start.x} cy={edge.start.y} r="3" />
            </g>
          ))}
        </svg>
        {graph.nodes.map((node) => {
          const own = interactions.filter((i) => i.from === node.id)
          return (
            <MapNode
              key={node.id}
              screen={screens.find((s) => s.id === node.id)!}
              start={node.id === start}
              x={node.x}
              y={node.y}
              revision={revision}
              dim={!relatedScreen(node.id)}
              onHover={(on) => setHover(on ? { screen: node.id } : null)}
              triggers={own.map((i) => i.element)}
              changes={groupByTrigger(own.filter((i) => i.targets)).length}
              onOpen={() => (location.hash = screenHref(node.id))}
              onPlaces={(found) => setPlaces((all) => ({ ...all, [node.id]: found }))}
            />
          )
        })}
        {graph.edges.map((edge) => (
          <MapLabel
            key={edge.id}
            link={interactions.find((i) => i.id === edge.id)!}
            {...edge.label}
            state={edgeClass(edge)}
            onHover={(on) => setHover(on ? { edge: edge.id } : null)}
            onOpen={() => {
              const { element, elementText } = interactions.find((i) => i.id === edge.id)!
              location.hash = screenHref(edge.from, element, elementText)
            }}
          />
        ))}
      </div>
    </div>
  )
}
