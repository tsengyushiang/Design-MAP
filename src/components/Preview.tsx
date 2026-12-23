import { useEffect, useRef } from 'react'
import type { Block } from '../../shared/types.ts'

export interface PreviewMessage {
  type: 'ready' | 'select' | 'trigger' | 'audit' | 'boxes' | 'key'
  id: string
  ids: string[]
  key: string
  text: string
  tag: string
  /** The clicked element and those around it, innermost first. */
  blocks: Block[]
  /** Where the linked elements of a thumbnail are, in its own pixels. */
  boxes: { id: string; x: number; y: number; width: number; height: number }[]
  items: { kind: string; variant: string; style: string; id: string; text: string }[]
}

interface Props {
  screen: string
  revision: number
  /** A past version of the project, or the design system's own screens. */
  version?: number | 'system'
  query?: string
  width?: string
  title?: string
  config?: object
  onMessage?: (message: PreviewMessage) => void
}

/** A sandboxed screen. `config` tells it what to mark and highlight. */
export function Preview({
  screen,
  revision,
  version,
  query = '',
  width = '100%',
  title = 'Preview',
  config,
  onMessage,
}: Props) {
  const frame = useRef<HTMLIFrameElement>(null)
  const ready = useRef(false)
  const latest = useRef({ config, onMessage })
  latest.current = { config, onMessage }
  const src = `/preview/${version ? `~${version}/` : ''}screens/${encodeURIComponent(screen)}.html${query}`

  const apply = () => frame.current?.contentWindow?.postMessage({ map: true, ...latest.current.config }, '*')

  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || !event.data?.map) return
      if (event.data.type === 'ready') {
        ready.current = true
        apply()
      }
      latest.current.onMessage?.(event.data)
    }
    addEventListener('message', listen)
    return () => removeEventListener('message', listen)
  }, [])

  const serialized = JSON.stringify(config)
  useEffect(() => {
    if (ready.current) apply()
  }, [serialized])

  return (
    <iframe key={`${src}:${revision}`} ref={frame} title={title} sandbox="allow-scripts" style={{ width }} src={src} />
  )
}
