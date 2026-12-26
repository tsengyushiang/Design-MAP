/** Lets the app hold a state on screen: `:hover` also matches [data-map-state~="hover"]. */
export const holdStates = (css: string) =>
  css.replace(/:(hover|focus-visible|focus-within|focus|active|disabled)(?![\w-])/g, (_all, name: string) => {
    const held = name === 'focus-visible' ? 'focus' : name
    return `:is(:${name},[data-map-state~="${held}"],[data-map-held~="${held}"])`
  })

/**
 * The script the preview adds, before the scripts of the project. In preview mode the page runs as
 * it is; while annotating or frozen, events are caught here and never reach the project.
 * It is added on the way out and never saved.
 */
const bridge = () => {
  interface At {
    id: string
    item?: string
    key?: string
    selector?: string
    text?: string
  }
  interface Trail {
    trail: At[]
    hover?: At
    focus?: At
  }
  const send = (message: object) => parent.postMessage({ map: true, ...message }, '*')
  const host = window as unknown as Record<string, unknown>
  const query = new URLSearchParams(location.search)
  let mode = 'preview'
  let frozen = false
  let replaying = false
  let config: Record<string, unknown> = {}
  let pointed: Element | null = null
  let pressed: Element | null = null
  let replayed = 0
  /** Clicks since the page loaded: how to get here again. */
  const trail: At[] = []

  // A declared state, as the address asks for it. With sample storage, the page stores for itself alone.
  const asked = query.get('as')
  const state = asked ? JSON.parse(asked) : undefined
  const sample = state?.storage as Record<string, unknown> | undefined

  // Without an origin there is no storage, but a page opened from a folder has it. What a page
  // stores is kept in the name of the frame, which the next page in it still has, and told to the
  // app, which gives it to the frames it makes later.
  let kept: Record<string, Record<string, string>> = {}
  try {
    kept = { ...JSON.parse(window.name) }
  } catch {
    // Nothing kept yet.
  }
  for (const name of ['localStorage', 'sessionStorage']) {
    let without = !!sample
    try {
      void (host[name] as Storage).length
    } catch {
      without = true
    }
    if (without) {
      const given = Object.entries(name === 'localStorage' ? (sample ?? {}) : {})
      const data = new Map<string, string>(
        sample
          ? given.map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)])
          : Object.entries(kept[name] ?? {}),
      )
      const keep = () => {
        if (sample) return
        kept[name] = Object.fromEntries(data)
        window.name = JSON.stringify(kept)
        send({ type: 'storage', storage: window.name })
      }
      Object.defineProperty(window, name, {
        configurable: true,
        value: {
          get length() {
            return data.size
          },
          key: (i: number) => [...data.keys()][i] ?? null,
          getItem: (k: string) => data.get(k) ?? null,
          setItem: (k: string, v: string) => {
            data.set(k, String(v))
            keep()
          },
          removeItem: (k: string) => {
            data.delete(k)
            keep()
          },
          clear: () => {
            data.clear()
            keep()
          },
        },
      })
    }
  }

  // While frozen, timers wait: nothing may close what is being looked at.
  type Timer = (run: unknown, ms?: number, ...args: unknown[]) => number
  const realTimeout = (host.setTimeout as Timer).bind(window)
  const realInterval = (host.setInterval as Timer).bind(window)
  const waiting: (() => void)[] = []
  const later = (run: unknown, keep: boolean) =>
    typeof run !== 'function'
      ? run
      : (...args: unknown[]) => {
          if (!frozen) run(...args)
          else if (keep) waiting.push(() => run(...args))
        }
  host.setTimeout = (run: unknown, ms?: number, ...args: unknown[]) => realTimeout(later(run, true), ms, ...args)
  host.setInterval = (run: unknown, ms?: number, ...args: unknown[]) => realInterval(later(run, false), ms, ...args)

  const words = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()
  // The cells of a table row would run together.
  const clean = (el: Element) =>
    (el.tagName === 'TR' ? Array.from(el.children, words).filter(Boolean).join(' · ') : words(el)).slice(0, 60)
  const quoted = (value: string) => `"${CSS.escape(value)}"`
  const byId = (id: string) => document.querySelector<HTMLElement>(`[data-map-id=${quoted(id)}]`)

  /** Where an element is, so that it can be found again after the page is loaded anew. */
  const locate = (el: Element): { at: At; el: Element } | null => {
    const unique = (node: Element) =>
      document.querySelectorAll(`[data-map-id=${quoted(node.getAttribute('data-map-id')!)}]`).length === 1
    // A component's page is read by its variant: the elements in it have no IDs of their own.
    const variant = el.closest('section[data-variant]')
    let anchor = variant ?? el.closest('[data-map-id]')
    while (anchor && !variant && !unique(anchor)) anchor = anchor.parentElement?.closest('[data-map-id]') ?? null
    if (!anchor) return null
    const id = anchor.getAttribute('data-map-id')!
    if (anchor === el) return { at: { id }, el }
    // Made by JavaScript: the static parent, the item and the key.
    const inside = (selector: string) => {
      const found = el.closest(selector)
      return found && found !== anchor && anchor.contains(found) ? found : null
    }
    const keyed = inside('[data-map-key]')
    const row = inside('[data-map-item]')
    if (keyed || row) {
      const target = keyed ?? row!
      const item = row?.getAttribute('data-map-item') ?? undefined
      const key = keyed?.getAttribute('data-map-key') ?? undefined
      return { at: { id, item, key, text: clean(target) }, el: target }
    }
    const path: string[] = []
    for (let node: Element = el; node !== anchor; node = node.parentElement!) {
      const same = [...node.parentElement!.children].filter((c) => c.tagName === node.tagName)
      path.unshift(`${node.tagName.toLowerCase()}:nth-of-type(${same.indexOf(node) + 1})`)
    }
    return { at: { id, selector: `:scope > ${path.join(' > ')}`, text: clean(el) }, el }
  }

  /** The element a locator names, or nothing. Never another one. */
  const find = (at: At): HTMLElement | null => {
    // Naming nothing, it is about the whole page, as a comment on a whole component is.
    if (!at.id && !at.item && !at.key && !at.selector) return document.body
    const anchor = byId(at.id)
    if (!anchor || (!at.item && !at.key && !at.selector)) return anchor
    let scope = anchor
    // An element that is itself in the item, as one button of a repeated row.
    if (at.item && !at.key && !at.selector && anchor.closest(`[data-map-item=${quoted(at.item)}]`)) return anchor
    if (at.item) {
      const row = anchor.querySelector<HTMLElement>(`[data-map-item=${quoted(at.item)}]`)
      if (!row) return null
      scope = row
    }
    if (at.key) {
      const match = `[data-map-key=${quoted(at.key)}]`
      return scope.matches(match) ? scope : scope.querySelector(match)
    }
    if (!at.selector) return scope
    const found = anchor.querySelector<HTMLElement>(at.selector)
    if (found && (!at.text || clean(found) === at.text)) return found
    return [...anchor.querySelectorAll<HTMLElement>('*')].find((el) => !!at.text && clean(el) === at.text) ?? null
  }

  const chain = (el: Element | null) => {
    const list: Element[] = []
    for (let node = el; node; node = node.parentElement) list.push(node)
    return list
  }
  const hold = (el: Element, state: string) => {
    const states = new Set((el.getAttribute('data-map-held') ?? '').split(' ').filter(Boolean))
    el.setAttribute('data-map-held', [...states.add(state)].join(' '))
  }

  const freeze = (hovered = pointed, focused = document.activeElement) => {
    if (frozen) return
    const focus = focused && focused !== document.body && focused !== document.documentElement ? focused : null
    for (const el of chain(hovered)) hold(el, 'hover')
    for (const el of chain(focus)) hold(el, el === focus ? 'focus' : 'focus-within')
    for (const el of chain(pressed)) hold(el, 'active')
    document.getAnimations().forEach((a) => a.pause())
    frozen = true
    const state = [hovered && 'hover', focus && 'focus', pressed && 'active'].filter(Boolean).join(' ')
    const how: Trail = { trail: trail.slice(-20) }
    if (hovered) how.hover = locate(hovered)?.at
    if (focus) how.focus = locate(focus)?.at
    send({ type: 'frozen', on: true, state: state || 'default', frozen: how })
  }

  const release = () => {
    if (!frozen) return
    frozen = false
    document.querySelectorAll('[data-map-held]').forEach((el) => el.removeAttribute('data-map-held'))
    document.getAnimations().forEach((a) => a.play())
    waiting.splice(0).forEach((run) => run())
    send({ type: 'frozen', on: false })
  }

  const pause = (ms: number) => new Promise((done) => realTimeout(done, ms))

  /** Done once the page is in the state it was asked for. */
  let settled = Promise.resolve()

  /** Types into a field, or into the one inside what was named, and tells the page as typing does. */
  const type = (el: HTMLElement, value: string) => {
    const fields = 'input, textarea, select, [contenteditable]'
    const field = el.matches(fields) ? el : el.querySelector<HTMLElement>(fields)
    if (!field) return
    // Told of, not given: the focus of the app stays where it is.
    field.dispatchEvent(new FocusEvent('focus'))
    field.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    if ('value' in field) field.value = value
    else field.textContent = value
    for (const name of ['input', 'change']) field.dispatchEvent(new Event(name, { bubbles: true }))
  }

  /** Brings a fresh page into a declared state: its clicks as a user does them, then what it hides and shows. */
  type Action = string | { fill: string; value: string }
  const enter = async ({
    click = [],
    hide = [],
    show = [],
  }: {
    click?: Action[]
    hide?: string[]
    show?: string[]
  }) => {
    const named = (ref: string) => {
      const byOwn = byId(ref)
      if (byOwn) return [byOwn]
      const [, key, item] = /^([^[\]]+)\[([^\]]+)\]$/.exec(ref) ?? [ref, ref]
      const all = [...document.querySelectorAll<HTMLElement>(`[data-map-key=${quoted(key)}]`)]
      return item === undefined ? all : all.filter((el) => el.closest(`[data-map-item=${quoted(item)}]`))
    }
    replaying = true
    for (const action of click) {
      const all = named(typeof action === 'string' ? action : action.fill)
      const el = all.find((found) => found.getClientRects().length) ?? all[0]
      if (typeof action === 'string') el?.click()
      else if (el) type(el, action.value)
      await pause(100)
    }
    for (const el of hide.flatMap(named)) el.setAttribute('hidden', '')
    for (const el of show.flatMap(named).flatMap(chain)) el.removeAttribute('hidden')
    replaying = false
    paint()
  }

  /** Does again what was done before freezing, then freezes. */
  const replay = async (how: Trail) => {
    await settled
    replaying = true
    trail.splice(0, trail.length, ...how.trail)
    for (const at of how.trail) {
      find(at)?.click()
      await pause(100)
    }
    const hovered = how.hover ? find(how.hover) : null
    for (const el of chain(hovered).reverse()) {
      for (const type of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter']) {
        el.dispatchEvent(new MouseEvent(type, { bubbles: type.endsWith('over') }))
      }
    }
    const focused = how.focus ? find(how.focus) : null
    focused?.focus()
    await pause(300)
    replaying = false
    freeze(hovered, focused)
    paint()
  }

  const annotating = () => !replaying && (mode === 'comment' || frozen)
  const stop = (event: Event) => {
    event.stopImmediatePropagation()
    event.preventDefault()
  }
  const listen = (types: string[], run: (event: Event) => void) =>
    types.forEach((type) => addEventListener(type, run, true))

  listen(['mousedown', 'mouseup', 'pointerdown', 'pointerup'], (event) => {
    if (numbered(event)) return stop(event)
    if (event.type === 'mousedown') pressed = event.target as Element
    if (event.type === 'mouseup') pressed = null
    if (annotating() || config.guard) stop(event)
  })
  listen(['dblclick', 'contextmenu', 'submit', 'input', 'change', 'touchstart', 'touchend'], (event) => {
    if (annotating()) stop(event)
  })
  /**
   * A link from one screen to another takes the frame's place in the history: the app adds the step
   * that Back returns from, and one of the frame's own would make Back seem to do nothing once.
   */
  const leave = (event: Event) => {
    const link = (event.target as Element).closest?.('a[href]')
    if (event.defaultPrevented || !(link instanceof HTMLAnchorElement) || link.target || link.download) return
    const screen = /features\/([^/]+)\/\1\.html$/
    if (!screen.test(location.pathname) || !screen.test(link.pathname)) return
    event.preventDefault()
    location.replace(link.href)
  }
  listen(['click'], (event) => {
    const target = event.target as Element
    const marker = numbered(event)
    if (marker) {
      stop(event)
      const { at, ids, unpick } = opens.get(marker) ?? {}
      if (unpick !== undefined) send({ type: 'unpick', unpick })
      else if (at) send({ type: 'marker', at, ids })
      return
    }
    const found = target instanceof Element ? locate(target) : null
    // The project's own clicks, and those done again for a comment, always go through.
    if (!event.isTrusted) return
    if (!annotating()) {
      // Using the page is a click away from the comment window.
      send({ type: 'away' })
      // One that only closes the window does nothing else.
      if (config.guard) return stop(event)
      if (found) trail.push(found.at)
      // Added now, to come after whatever the project listens with.
      addEventListener('click', leave, { once: true })
      return
    }
    stop(event)
    if (!found) return send({ type: 'miss' })
    const picked = { at: found.at, tag: found.el.tagName.toLowerCase(), text: clean(found.el) }
    const { left, top, width, height } = found.el.getBoundingClientRect()
    const { clientX, clientY } = event as MouseEvent
    send({
      type: 'select',
      ...picked,
      trail: trail.slice(-20),
      // Where it is, and where on it the click was: the app puts the comment window there.
      rect: { x: left, y: top, width, height },
      point: { x: clientX - left, y: clientY - top },
    })
  })
  // While frozen, the project must not hear that the pointer or the focus left.
  listen(
    ['mouseover', 'mouseout', 'mouseenter', 'mouseleave', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave'],
    (event) => {
      if (event.type === 'mouseover' && event.target instanceof Element && event.isTrusted && !numbered(event)) {
        pointed = event.target
        frame(event.target)
      }
      if (frozen && !replaying) event.stopImmediatePropagation()
    },
  )
  listen(['focus', 'blur', 'focusin', 'focusout'], (event) => {
    if (frozen && !replaying) event.stopImmediatePropagation()
  })
  listen(['keydown', 'keyup'], (event) => {
    const { key, ctrlKey, metaKey } = event as KeyboardEvent
    const typing = (event.target as Element).closest?.('input, textarea, select, [contenteditable]')
    if (annotating() && ['Enter', ' ', 'Escape'].includes(key)) stop(event)
    if (event.type !== 'keydown' || ctrlKey || metaKey) return
    if (key === 'F2' || key === 'Escape' || !typing) send({ type: 'key', key })
  })

  // While annotating, the element under the pointer is framed: a click then takes it.
  const frame = (element: Element | null) => {
    document.querySelectorAll('[data-map-hover]').forEach((el) => el.removeAttribute('data-map-hover'))
    if (!annotating() || !element) return
    const found = locate(element)
    found?.el.setAttribute('data-map-hover', '')
  }

  /** Shows a block that has to be seen, and the hidden blocks around it. */
  const reveal = (element: Element | null) => {
    for (const el of chain(element)) {
      if (!el.hasAttribute('hidden')) continue
      el.removeAttribute('hidden')
      el.setAttribute('data-map-hidden', '')
    }
  }

  /** Scrolled out of an element that scrolls or cuts off its content. */
  const clipped = (el: Element, box: DOMRect) => {
    for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(up)
      if (overflowX === 'visible' && overflowY === 'visible') continue
      const room = up.getBoundingClientRect()
      if (box.bottom <= room.top || box.top >= room.bottom || box.right <= room.left || box.left >= room.right)
        return true
    }
    return false
  }

  /** Under something else, as a fixed bar, wherever it is within view. */
  const covered = (el: Element, box: DOMRect) => {
    const x = Math.min(4, box.width / 4)
    const y = Math.min(4, box.height / 4)
    const points = [
      [box.left + box.width / 2, box.top + box.height / 2],
      [box.left + x, box.top + y],
      [box.right - x, box.top + y],
      [box.left + x, box.bottom - y],
      [box.right - x, box.bottom - y],
    ].filter(([px, py]) => px >= 0 && py >= 0 && px < innerWidth && py < innerHeight)
    // A marker is never what covers an element.
    return (
      points.length > 0 &&
      !points.some(([px, py]) => {
        const hit = document.elementsFromPoint(px, py).find((h) => !h.closest('.map-marker'))
        return hit && (el.contains(hit) || hit.contains(el))
      })
    )
  }

  /** A number of a comment, the letter of a step, or the name tag of a component. */
  interface Marker {
    at: At
    label: string
    /** The comments a number stands for: a click on it opens them. */
    ids?: string[]
    /** A ✕ on what the comment in the making points at: a click takes it out. */
    unpick?: string
    step?: boolean
    part?: Element
  }
  let marked: Marker[] = []
  const opens = new WeakMap<Element, Marker>()
  /** The clickable mark under an event, which is MAP's and not the page's. */
  const numbered = (event: Event) => (event.target as Element).closest?.('.map-comment')
  const badges = (markers: Marker[]) => {
    marked = markers
    document.querySelectorAll('.map-marker').forEach((m) => m.remove())
    const placed: DOMRect[] = []
    const missing: string[] = []
    for (const marker of markers) {
      const el = marker.part ?? find(marker.at)
      const box = el?.getBoundingClientRect()
      // A hidden or absent element has no place to put a marker on.
      if (!box || (!box.width && !box.height)) {
        if (!marker.step && !marker.part) missing.push(marker.label)
        continue
      }
      if (clipped(el!, box) || covered(el!, box)) continue
      const badge = document.createElement('div')
      badge.className = marker.step ? 'map-marker map-step' : marker.part ? 'map-marker map-tag' : 'map-marker'
      badge.textContent = marker.label
      if (marker.ids || marker.unpick !== undefined) {
        badge.classList.add('map-comment')
        opens.set(badge, marker)
      }
      document.body.append(badge)
      const put = (left: number, top: number) => {
        badge.style.left = `${Math.max(0, left + scrollX)}px`
        badge.style.top = `${Math.max(0, top + scrollY)}px`
        return badge.getBoundingClientRect()
      }
      const taken = (own: DOMRect) =>
        placed.find((p) => own.left < p.right && own.right > p.left && own.top < p.bottom && own.bottom > p.top)
      let own: DOMRect
      let hit: DOMRect | undefined
      if (marker.part) {
        // A name tag keeps to its own element: at the right corner, clear of the letters and numbers
        // at the left one, or else along the bottom edge, and further down only when all are taken.
        const wide = badge.offsetWidth
        const right = box.right - wide
        const spots: [number, number][] = [
          [right, box.top - 8],
          [right, box.bottom - 6],
          [box.left + (box.width - wide) / 2, box.bottom - 6],
          [box.left, box.bottom - 6],
        ]
        own = put(...(spots.find(([left, top]) => !taken(put(left, top))) ?? spots[1]))
        while ((hit = taken(own))) own = put(right, hit.bottom + 2)
      } else {
        // Elements that start at the same corner would hide each other's marker.
        own = put(box.left - 8, box.top - 8)
        while ((hit = taken(own))) own = put(hit.right + 2, own.top)
      }
      placed.push(own)
    }
    return missing
  }

  let told = ''
  let scrolled = ''
  let anchored = ''
  /** Where the element the comment window belongs to is now: the window follows it. */
  const anchor = () => {
    const at = config.anchor as At | undefined
    const box = at && find(at)?.getBoundingClientRect()
    const rect =
      box && (box.width || box.height) ? { x: box.left, y: box.top, width: box.width, height: box.height } : null
    const report = at ? JSON.stringify({ of: JSON.stringify(at), rect }) : ''
    if (report === anchored) return
    anchored = report
    if (report) send({ type: 'anchor', ...JSON.parse(report) })
  }
  /** What is said of each marked element, shown while it is pointed at. */
  const tips = new Map<Element, string[]>()
  let over: Element | null = null
  const tip = () => {
    document.querySelectorAll('.map-note').forEach((n) => n.remove())
    const el = chain(over).find((node) => tips.has(node))
    const place = el?.getBoundingClientRect()
    if (!place) return
    const note = document.createElement('div')
    note.className = 'map-note'
    note.textContent = tips.get(el!)!.join('\n')
    // Outside the body, which is watched for changes.
    document.documentElement.append(note)
    const below = place.bottom + 10
    const top = below + note.offsetHeight > innerHeight ? place.top - note.offsetHeight - 10 : below
    note.style.top = `${Math.max(0, top) + scrollY}px`
    note.style.left = `${Math.max(8, Math.min(place.left, innerWidth - 268)) + scrollX}px`
  }
  addEventListener(
    'mouseover',
    (event) => {
      over = event.isTrusted ? (event.target as Element) : over
      tip()
    },
    true,
  )
  // Gone from the page altogether.
  document.addEventListener('mouseleave', () => {
    over = null
    tip()
  })

  /** What makes an element look as it does. Outlines are left out: the marks of the app are outlines. */
  const LOOKS =
    'color background-color background-image border-top border-right border-bottom border-left border-radius box-shadow font text-align text-decoration-line opacity visibility z-index transform filter fill stroke'.split(
      ' ',
    )

  /**
   * Names every element of the page the same way in one version of it as in another: by its ID and
   * repeated item, and what a script made without one by its place under the nearest that has.
   */
  const keys = () => {
    const found = new Map<Element, string>()
    const taken = new Map<string, number>()
    const walk = (parent: Element, under: string) => {
      const tags = new Map<string, number>()
      for (const el of parent.children) {
        if (el.matches('script, style, .map-marker, .map-note')) continue
        const id = el.getAttribute('data-map-id')
        let key: string
        if (id) {
          const name = `${id}@${el.closest('[data-map-item]')?.getAttribute('data-map-item') ?? ''}`
          const n = taken.get(name) ?? 0
          taken.set(name, n + 1)
          key = `${name}#${n}`
        } else {
          const n = tags.get(el.tagName) ?? 0
          tags.set(el.tagName, n + 1)
          key = `${under}>${el.tagName}${n}`
        }
        found.set(el, key)
        walk(el, key)
      }
    }
    found.set(document.body, 'body')
    walk(document.body, 'body')
    return found
  }

  const digest = (value: unknown) => {
    // Addresses of the page as it was differ only by where they are served from.
    const all = JSON.stringify(value).replaceAll('~before/', '')
    let hash = 0
    for (let i = 0; i < all.length; i++) hash = (Math.imul(hash, 31) + all.charCodeAt(i)) | 0
    return `${all.length}:${hash}`
  }

  /**
   * The page as it renders, in a few letters, and whether it shows any of the files named. With
   * `detail`, the same of each element, so that two versions tell which differ.
   */
  const fingerprint = async (files: string[], detail: boolean) => {
    await settled
    if (document.readyState !== 'complete') await new Promise((done) => addEventListener('load', done, { once: true }))
    await document.fonts.ready
    await pause(500)
    // What moves is compared where it ends.
    for (const animation of document.getAnimations()) {
      try {
        animation.finish()
      } catch {
        animation.pause()
        animation.currentTime = 0
      }
    }
    const seen: unknown[] = []
    const items: string[][] = []
    const named = detail ? keys() : undefined
    for (const el of [document.documentElement, document.body, ...document.body.querySelectorAll('*')]) {
      if (el.matches('script, style, .map-marker, .map-note') || !el.getClientRects().length) continue
      const { x, y, width, height } = el.getBoundingClientRect()
      // The space between tags says nothing: one more child brings one more of it.
      const own = [...el.childNodes].flatMap((n) => (n.nodeType === 3 && n.textContent!.trim()) || [])
      const field = el as HTMLInputElement
      const content: unknown[] = [el.tagName, own.join(' '), field.value, field.checked]
      content.push(...['src', 'placeholder', 'd', 'points'].map((n) => el.getAttribute(n)))
      const looks: string[] = []
      for (const pseudo of [null, '::before', '::after']) {
        const style = getComputedStyle(el, pseudo)
        if (!pseudo || style.content !== 'none')
          looks.push(style.content, ...LOOKS.map((n) => style.getPropertyValue(n)))
      }
      seen.push([x + scrollX, y + scrollY, width, height].map(Math.round), content, looks)
      const key = named?.get(el)
      if (!key) continue
      const parent = el === document.body ? '' : named!.get(el.parentElement!)!
      const around = el.parentElement!.getBoundingClientRect()
      const at = [x - around.x, y - around.y, width, height].map(Math.round)
      // The size of what holds others follows from them.
      items.push([key, parent, digest(content), digest([looks, el.children.length ? 0 : at.slice(2)]), String(at)])
    }
    const all = JSON.stringify(seen)
    const uses = files.some((file) => all.includes(encodeURI(file.slice(file.lastIndexOf('/') + 1))))
    send({ type: 'print', print: digest(seen), uses, ...(detail && { items }) })
  }

  /** Brings the first element framed as changed into view, once the state is reached. */
  const showChange = async () => {
    await settled
    if (document.readyState !== 'complete') await new Promise((done) => addEventListener('load', done, { once: true }))
    await pause(300)
    paint()
    const framed = [...document.querySelectorAll('[data-map-changed]')].filter((el) => el.getClientRects().length)
    const first = framed.find((el) => el.getBoundingClientRect().height < innerHeight) ?? framed[0]
    const box = first?.getBoundingClientRect()
    if (box && (box.top < 0 || box.bottom > innerHeight)) first.scrollIntoView({ block: 'center' })
  }
  let shownChange = ''
  let printed = false

  const observer = new MutationObserver(() => requestAnimationFrame(() => paint()))
  /** Marks what the app wants marked. Again whenever the page changes. */
  const paint = () => {
    if (!document.body) return
    observer.disconnect()
    const names = [
      'data-map-selected',
      'data-map-changed',
      'data-map-picked',
      'data-map-state',
      'data-map-action',
      'data-map-part',
    ]
    for (const name of names) document.querySelectorAll(`[${name}]`).forEach((el) => el.removeAttribute(name))
    for (const el of document.querySelectorAll('[data-map-hidden]')) {
      el.removeAttribute('data-map-hidden')
      el.setAttribute('hidden', '')
    }
    for (const id of (config.changed as string[]) ?? []) byId(id)?.setAttribute('data-map-changed', '')
    const differing = new Set((config.changes as string[]) ?? [])
    if (differing.size) {
      for (const [el, key] of keys()) if (differing.has(key)) el.setAttribute('data-map-changed', '')
    }
    for (const at of (config.picked as At[]) ?? []) find(at)?.setAttribute('data-map-picked', '')
    const selected = config.selected ? find(config.selected as At) : null
    if (selected) {
      reveal(selected)
      selected.setAttribute('data-map-selected', '')
      const state = config.state as string | undefined
      if (state && state !== 'default') selected.setAttribute('data-map-state', state)
    }
    tips.clear()
    const steps = config.actions ? ((config.steps as { at: At; label: string; tip: string }[]) ?? []) : []
    for (const { at, tip: text } of steps) {
      const el = find(at)
      if (!el) continue
      el.setAttribute('data-map-action', '')
      tips.set(el, [...(tips.get(el) ?? []), text])
    }
    const parts: Marker[] = []
    for (const { id, label, tip: text } of (config.parts as { id: string; label: string; tip: string }[]) ?? []) {
      // A page may make more of an element with a script: each is a copy to see.
      for (const el of document.querySelectorAll(`[data-map-id=${quoted(id)}]`)) {
        el.setAttribute('data-map-part', '')
        tips.set(el, [...(tips.get(el) ?? []), text])
        parts.push({ at: { id }, label, part: el })
      }
    }
    tip()
    const wanted = JSON.stringify(config.scroll && config.selected)
    if (selected && wanted !== scrolled) {
      scrolled = wanted
      selected.scrollIntoView({ block: 'nearest' })
    }
    const missing = badges([
      ...((config.markers as { at: At; label: string }[]) ?? []),
      ...steps.map(({ at, label }) => ({ at, label, step: true })),
      // Last, so that they are the ones to make way.
      ...parts,
    ])
    const changed = config.changed as string[] | undefined
    const report = JSON.stringify({
      missing,
      ...(changed && { changed: changed.some((id) => byId(id)?.getClientRects().length) }),
    })
    if (report !== told) {
      told = report
      send({ type: 'located', ...JSON.parse(report) })
    }
    anchor()
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true })
  }
  // Markers lie on the page, not in what scrolls inside it, so they are placed again.
  let placing = 0
  addEventListener(
    'scroll',
    () => {
      if (placing || (!marked.length && !config.anchor)) return
      placing = requestAnimationFrame(() => {
        placing = 0
        observer.disconnect()
        badges(marked)
        tip()
        anchor()
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true })
      })
    },
    true,
  )
  addEventListener('resize', () => paint())
  addEventListener('load', () => paint())

  // Told to the app, which puts the page back there when it loads it again after a change. The
  // document is '', an element that scrolls on its own goes by its ID.
  type Places = Record<string, [number, number]>
  const places: Places = {}
  addEventListener(
    'scroll',
    (event) => {
      const target = event.target
      const id = target instanceof Element ? target.getAttribute('data-map-id') : ''
      if (target instanceof Element && !id) return
      places[id!] = target instanceof Element ? [target.scrollLeft, target.scrollTop] : [scrollX, scrollY]
      send({ type: 'scrolled', places })
    },
    true,
  )
  const scrollBack = (to: Places) => {
    for (const [id, [left, top]] of Object.entries(to)) {
      const target = id ? byId(id) : window
      target?.scrollTo({ left, top, behavior: 'instant' })
    }
  }

  addEventListener('message', (event) => {
    if (event.source !== parent || !event.data?.map) return
    const back = event.data.scrollTo as Places | undefined
    if (back) {
      scrollBack(back)
      // Again once everything is there: the page may not be tall enough yet.
      if (document.readyState !== 'complete') addEventListener('load', () => scrollBack(back))
      return
    }
    config = event.data
    if (config.print && !printed) {
      printed = true
      void fingerprint(config.print as string[], !!config.detail)
    }
    const changes = JSON.stringify(config.changes ?? '')
    if (changes !== shownChange) {
      shownChange = changes
      if (config.changes) void showChange()
    }
    mode = (config.mode as string) ?? mode
    if (mode !== 'comment' && !frozen) frame(null)
    const freezing = config.freeze as boolean | undefined
    const again = config.replay as (Trail & { n: number }) | undefined
    if (again && again.n !== replayed) {
      replayed = again.n
      void replay(again)
    } else if (freezing && !replaying) freeze()
    else if (freezing === false) release()
    paint()
  })

  addEventListener('DOMContentLoaded', () => {
    // Once, after the scripts of the project have run: the page can be used from there.
    if (state) settled = enter(state)
    // For the browser that measures the layout, which has no app to tell it.
    host.mapSettled = settled
    // A component's demo page shows one variant, which is what elements in it are found by.
    const variant = query.get('variant')
    // Dots behind a component tell it apart from the page it happens to be on.
    if (variant) document.documentElement.setAttribute('data-map-board', '')
    for (const section of document.querySelectorAll<HTMLElement>('section[data-variant]')) {
      section.setAttribute('data-map-id', `v-${section.dataset.variant}`)
      if (variant && section.dataset.variant !== variant) section.style.display = 'none'
    }
    const match = /features\/([^/]+)\/\1\.html$/.exec(location.pathname)
    const page = decodeURIComponent(location.pathname.replace(/^\/preview\/(~p\/[^/]+\/)?/, ''))
    send({ type: 'ready', screen: match ? decodeURIComponent(match[1]) : '', page })
  })
}

const STYLE = `
[data-map-board] body { min-height: 100vh; box-sizing: border-box; background-image: radial-gradient(circle, rgba(100, 116, 139, 0.35) 1px, transparent 1.5px) !important; background-size: 16px 16px !important; }
[data-map-hidden] { outline: 2px dashed #94a3b8; outline-offset: 2px; }
[data-map-hover] { outline: 2px solid #2563eb !important; outline-offset: 1px; box-shadow: inset 0 0 0 100vmax rgba(37, 99, 235, 0.08) !important; cursor: crosshair !important; }
[data-map-picked] { outline: 3px solid #2563eb !important; outline-offset: 2px; }
[data-map-selected] { outline: 2px solid #7c3aed !important; outline-offset: 2px; }
[data-map-action] { outline: 2px dashed #7c3aed !important; outline-offset: 2px; }
[data-map-changed] { outline: 2px dashed #d97706 !important; outline-offset: 2px; }
[data-map-part] { outline: 2px solid #0f766e !important; outline-offset: -2px; }
[data-map-part][data-map-action] { outline: 2px dashed #7c3aed !important; outline-offset: 2px; box-shadow: 0 0 0 2px #0f766e !important; }
.map-note { position: absolute; z-index: 2147483646; max-width: 260px; padding: 6px 10px; border-radius: 8px; background: #5b21b6; color: #fff; font: 13px/1.5 system-ui, sans-serif; white-space: pre-wrap; pointer-events: none; }
.map-marker { position: absolute; z-index: 2147483647; min-width: 20px; padding: 0 4px; border-radius: 10px;
  background: #7c3aed; color: #fff; font: bold 12px/20px system-ui; text-align: center; pointer-events: none; }
.map-comment { pointer-events: auto; cursor: pointer; }
.map-step { border-radius: 4px; }
.map-tag { z-index: 2147483645; border-radius: 4px; background: #0f766e; font: 600 11px/16px system-ui; white-space: nowrap; }
`

export function previewHtml(source: string): string {
  const html = source.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/gi, (_all, a, css, b) => a + holdStates(css) + b)
  const extra = `<style>${STYLE}</style><script>(${bridge.toString()})()</script>`
  // First in the head, so that it hears every event before the project does.
  const head = /<head[^>]*>/i.exec(html)
  const at = head ? head.index + head[0].length : 0
  return html.slice(0, at) + extra + html.slice(at)
}
