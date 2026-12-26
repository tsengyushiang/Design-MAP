import { useEffect, useRef, useState, type ComponentPropsWithRef } from 'react'
import type { Box, Frozen, Locator, Point } from '../../shared/types.ts'
import { viewed } from '../features/shell/address.ts'
import { featurePath } from '../features/shell/screenLink.ts'

export interface PreviewMessage {
  type:
    | 'ready'
    | 'select'
    | 'key'
    | 'frozen'
    | 'located'
    | 'scrolled'
    | 'marker'
    | 'unpick'
    | 'anchor'
    | 'away'
    | 'miss'
    | 'print'
  /** The screen the page now shows: links inside it lead to others. */
  screen: string
  /** The file of the page it now shows. */
  page: string
  /** The element that was clicked, or the one a clicked number is on. */
  at: Locator
  /** The comments of a clicked number. */
  ids: string[]
  /** The label of the place a clicked ✕ is on, empty for what the comment is about. */
  unpick: string
  /** Where an element is in the page as seen, and where on it the click was. */
  rect: Box | null
  point: Point
  /** Which element the place told of belongs to. */
  of: string
  tag: string
  text: string
  key: string
  /** Whether the page is frozen, how to get back there and the states held. */
  on: boolean
  frozen: Frozen
  state: string
  /** Markers whose element is not on screen. */
  missing: string[]
  /** Whether a changed element is on screen, when told of some. */
  changed?: boolean
  /** How the page renders, when asked to tell, and whether it shows any of the files asked about. */
  print: string
  uses: boolean
  /** Clicks since the page loaded. */
  trail: Locator[]
  items: { kind: string; variant: string; style: string; id: string; text: string }[]
}

interface Props {
  /** The page to show, inside the project or the design system. */
  path: string
  /** The page is loaded again when this changes, and stays where it was scrolled to. */
  revision: number
  /** Loaded again from the start when this changes. */
  reload?: number
  /** The design system's own pages instead of the project's. */
  version?: 'system'
  query?: string
  width?: string
  title?: string
  config?: object
  onMessage?: (message: PreviewMessage) => void
  /** Starts with nothing stored and keeps nothing, as one picture among others. */
  isolated?: boolean
  /** The page as it was before the last message that changed anything. */
  before?: boolean
}

/** What the pages of each project stored: theirs from one page, tab and reload to the next. */
const stored = new Map<string, string>()

/** Starts the previews over with nothing stored, as a person asks for with reload. */
export const forgetStored = () => stored.clear()

const encode = (path: string) => path.split('/').map(encodeURIComponent).join('/')

/** A frame that keeps the address it was made with. */
function Frame({
  start,
  holds,
  ...props
}: ComponentPropsWithRef<'iframe'> & { start: () => string; holds: () => string }) {
  const [src] = useState(start)
  // The page reads it from the name before any of its scripts run.
  const [name] = useState(holds)
  return <iframe {...props} name={name} src={src} />
}

/** A sandboxed page running the project's own scripts. `config` tells it what to mark. */
export function Preview({
  path,
  revision,
  reload = 0,
  version,
  query = '',
  width = '100%',
  title = 'Preview',
  config,
  onMessage,
  isolated,
  before,
}: Props) {
  const frame = useRef<HTMLIFrameElement>(null)
  const ready = useRef(false)
  const latest = useRef({ config, onMessage })
  latest.current = { config, onMessage }
  // The page in the frame, which a link in it may have changed.
  const showing = useRef(path)
  const [asked, setAsked] = useState(0)
  // Where the page in the frame is scrolled to, and where the next one is to be.
  const scroll = useRef<{ page: string; places: object }>({ page: path, places: {} })
  const restore = useRef<object | null>(null)
  const loaded = useRef(revision)

  useEffect(() => {
    if (revision === loaded.current) return
    loaded.current = revision
    if (scroll.current.page === showing.current) restore.current = scroll.current.places
  }, [revision])

  useEffect(() => {
    if (path === showing.current) return
    showing.current = path
    setAsked((n) => n + 1)
  }, [path])

  const project = viewed()
  const own = project ? `~p/${encodeURIComponent(project)}/${before ? '~before/' : ''}` : ''
  const prefix = version ? `~${version}/` : own
  const owner = useRef(prefix)
  owner.current = prefix
  const apply = () => frame.current?.contentWindow?.postMessage({ map: true, ...latest.current.config }, '*')

  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || !event.data?.map) return
      if (event.data.type === 'storage') {
        if (!isolated) stored.set(owner.current, String(event.data.storage))
        return
      }
      if (event.data.type === 'scrolled') {
        scroll.current = { page: showing.current, places: event.data.places }
        return
      }
      if (event.data.type === 'ready') {
        ready.current = true
        if (event.data.screen) showing.current = featurePath(event.data.screen)
        else if (event.data.page?.startsWith('spec/')) showing.current = event.data.page
        apply()
        const places = restore.current
        restore.current = null
        scroll.current = { page: showing.current, places: places ?? {} }
        // After the marks, which may scroll to what they frame.
        if (places) frame.current?.contentWindow?.postMessage({ map: true, scrollTo: places }, '*')
      }
      latest.current.onMessage?.(event.data)
    }
    addEventListener('message', listen)
    return () => removeEventListener('message', listen)
  }, [isolated])

  const serialized = JSON.stringify(config)
  useEffect(() => {
    if (ready.current) apply()
  }, [serialized])

  return (
    <Frame
      // Loaded again only when asked to: a link followed inside keeps the page it led to.
      key={`${prefix}|${query}|${revision}|${reload}|${asked}`}
      ref={frame}
      title={title}
      sandbox="allow-scripts allow-forms allow-modals"
      style={{ width }}
      holds={() => (isolated ? '' : (stored.get(prefix) ?? ''))}
      start={() => `/preview/${prefix}${encode(showing.current)}${query}`}
    />
  )
}
