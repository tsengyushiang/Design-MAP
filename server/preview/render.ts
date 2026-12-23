/** Lets the app hold a state on screen: `:hover` also matches [data-map-state="hover"]. */
export const holdStates = (css: string) =>
  css.replace(
    /:(hover|focus-visible|focus|active|disabled)(?![\w-])/g,
    (_all, name: string) => `:is(:${name},[data-map-state="${name.replace('-visible', '')}"])`,
  )

/** The only script that runs in a preview. It is added on the way out and never saved. */
const bridge = () => {
  const send = (message: object) => parent.postMessage({ map: true, ...message }, '*')
  let mode = 'comment'
  let actions: { element: string; type: string; targets?: string[] }[] = []
  // What the file itself hides. Annotating can show all of it.
  const original = new Set(document.querySelectorAll('body [hidden]'))
  /** Shows a block that has to be seen, and the hidden blocks around it. */
  const reveal = (element: Element | null) => {
    for (let el = element; el; el = el.parentElement) {
      if (!el.hasAttribute('hidden')) continue
      el.removeAttribute('hidden')
      el.setAttribute('data-map-hidden', '')
    }
  }
  const byId = (id: string) => document.querySelector<HTMLElement>(`[data-map-id="${CSS.escape(id)}"]`)

  const change = (clicked: string[]) => {
    const trigger = clicked.find((id) => actions.some((a) => a.element === id))
    const tab = trigger ? byId(trigger) : null
    if (tab?.classList.contains('tab')) {
      for (const el of tab.parentElement!.querySelectorAll(':scope > .tab')) {
        el.setAttribute('aria-selected', String(el === tab))
      }
    }
    // Hiding first, so that one click can swap one panel for another.
    for (const type of ['hide', 'show', 'toggle']) {
      for (const action of actions.filter((a) => a.element === trigger && a.type === type)) {
        for (const target of action.targets ?? []) {
          const el = byId(target)
          if (!el) continue
          el.hidden = type === 'hide' || (type === 'toggle' && !el.hidden)
          el.removeAttribute('data-map-hidden')
        }
      }
    }
  }

  addEventListener(
    'click',
    (event) => {
      event.preventDefault()
      const chain: Element[] = []
      for (let el = (event.target as Element).closest('[data-map-id]'); el;) {
        chain.push(el)
        el = el.parentElement?.closest('[data-map-id]') ?? null
      }
      if (!chain.length) return
      const blocks = chain.map((el) => ({
        id: el.getAttribute('data-map-id')!,
        tag: el.tagName.toLowerCase(),
        text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60),
      }))
      const ids = blocks.map((b) => b.id)
      if (mode === 'preview') change(ids)
      send({ ...blocks[0], type: mode === 'preview' ? 'trigger' : 'select', ids, blocks })
    },
    true,
  )
  addEventListener('submit', (event) => event.preventDefault(), true)
  // While annotating, the element under the pointer is framed: a click then takes it.
  const point = (element: Element | null) => {
    document.querySelectorAll('[data-map-hover]').forEach((el) => el.removeAttribute('data-map-hover'))
    if (mode === 'comment' && !document.documentElement.hasAttribute('data-map-thumbnail')) {
      element?.closest('[data-map-id]')?.setAttribute('data-map-hover', '')
    }
  }
  addEventListener('mouseover', (event) => point(event.target as Element))
  document.documentElement.addEventListener('mouseleave', () => point(null))
  addEventListener('keydown', (event) => {
    if ((event.target as Element).closest('input, textarea, select') || event.ctrlKey || event.metaKey) return
    send({ type: 'key', key: event.key })
  })

  const audit = () => {
    const kinds: Record<string, string> = {
      button: 'button, .button',
      heading: 'h1, h2, h3',
      input: 'input, select, textarea',
      link: 'a',
      card: '.card',
    }
    const items = Object.entries(kinds).flatMap(([kind, selector]) =>
      [...document.querySelectorAll<HTMLElement>(selector)]
        .filter((el) => el.dataset.mapId)
        .map((el) => {
          const s = getComputedStyle(el)
          const style = [
            `background ${s.backgroundColor}`,
            `color ${s.color}`,
            `font ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`,
            `padding ${s.padding}`,
            `radius ${s.borderRadius}`,
            `border ${s.borderTopWidth} ${s.borderTopStyle}`,
          ].join('; ')
          // Variants are meant to look different, so each is compared only with its own.
          const variant = [...el.classList].filter((c) => c.startsWith('button-') || c === 'tab')
          if (el.getAttribute('aria-selected') === 'true') variant.push('selected')
          return {
            kind,
            variant: variant.join(' '),
            style,
            id: el.dataset.mapId,
            text: (el.textContent ?? '').trim().slice(0, 40),
          }
        }),
    )
    send({ type: 'audit', items })
  }

  let markers: { id: string; label: string }[] = []
  /** A thumbnail tells the map where its clickable elements are. */
  const report = () => {
    if (!document.documentElement.hasAttribute('data-map-thumbnail')) return
    const boxes = [...document.querySelectorAll('[data-map-linked]')].flatMap((el) => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return width || height ? [{ id: el.getAttribute('data-map-id'), x, y, width, height }] : []
    })
    send({ type: 'boxes', boxes })
  }
  const draw = () => {
    report()
    document.querySelectorAll('.map-marker').forEach((m) => m.remove())
    const placed: DOMRect[] = []
    for (const marker of markers) {
      const box = byId(marker.id)?.getBoundingClientRect()
      // A hidden element has no place to put a marker on.
      if (!box || (!box.width && !box.height)) continue
      const badge = document.createElement('div')
      badge.className = 'map-marker'
      badge.textContent = marker.label
      badge.style.left = `${Math.max(0, box.left + scrollX - 8)}px`
      badge.style.top = `${Math.max(0, box.top + scrollY - 8)}px`
      document.body.append(badge)
      // Elements that start at the same corner would hide each other's marker.
      let own = badge.getBoundingClientRect()
      let hit: DOMRect | undefined
      while (
        (hit = placed.find((p) => own.left < p.right && own.right > p.left && own.top < p.bottom && own.bottom > p.top))
      ) {
        badge.style.left = `${hit.right + scrollX + 2}px`
        own = badge.getBoundingClientRect()
      }
      placed.push(own)
    }
  }
  addEventListener('resize', draw)
  addEventListener('load', draw)

  addEventListener('message', (event) => {
    if (event.source !== parent || !event.data?.map) return
    const { selected, state, changed = [], linked = [], audit: wanted, scroll } = event.data
    const { picked = [] } = event.data
    const next = event.data.mode ?? mode
    // What the user opened stays open. Blocks shown only to be annotated are hidden again.
    for (const el of document.querySelectorAll('[data-map-hidden]')) el.setAttribute('hidden', '')
    mode = next
    if (mode !== 'comment') point(null)
    document.documentElement.toggleAttribute('data-map-thumbnail', !!event.data.thumbnail)
    actions = event.data.actions ?? []
    for (const name of [
      'data-map-selected',
      'data-map-changed',
      'data-map-linked',
      'data-map-picked',
      'data-map-hidden',
      'data-map-state',
    ]) {
      document.querySelectorAll(`[${name}]`).forEach((el) => el.removeAttribute(name))
    }
    for (const id of changed) byId(id)?.setAttribute('data-map-changed', '')
    for (const id of linked) byId(id)?.setAttribute('data-map-linked', '')
    for (const id of picked) byId(id)?.setAttribute('data-map-picked', '')
    if (event.data.reveal) original.forEach(reveal)
    for (const id of [...changed, ...picked]) reveal(byId(id))
    const target = selected && byId(selected)
    reveal(target || null)
    if (target) {
      target.setAttribute('data-map-selected', '')
      if (scroll) target.scrollIntoView({ block: 'center' })
      if (state && state !== 'default') target.setAttribute('data-map-state', state)
    }
    markers = event.data.markers ?? []
    draw()
    if (wanted) audit()
  })
  send({ type: 'ready' })
}

const STYLE = `
[hidden] { display: none !important; }
[data-map-hidden] { outline: 2px dashed #94a3b8; outline-offset: 2px; opacity: 0.7; }
[data-map-hover] { outline: 2px solid #2563eb !important; outline-offset: 1px; box-shadow: inset 0 0 0 100vmax rgba(37, 99, 235, 0.08) !important; cursor: crosshair !important; }
[data-map-picked] { outline: 3px solid #2563eb !important; outline-offset: 2px; }
[data-map-selected] { outline: 2px solid #7c3aed !important; outline-offset: 2px; }
[data-map-changed] { outline: 2px dashed #d97706 !important; outline-offset: 2px; }
[data-map-linked] { outline: 2px dashed #2563eb !important; outline-offset: 2px; cursor: pointer !important; }
[data-map-thumbnail] [data-map-linked] { outline: 10px solid #2563eb !important; outline-offset: 4px; }
[data-map-thumbnail] [data-map-selected] { outline: 16px solid #7c3aed !important; outline-offset: 4px; }
.map-marker { position: absolute; z-index: 2147483647; min-width: 20px; padding: 0 4px; border-radius: 10px;
  background: #7c3aed; color: #fff; font: bold 12px/20px system-ui; text-align: center; pointer-events: none; }
`

export function previewHtml(source: string, nonce: string): string {
  const html = source.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/gi, (_all, a, css, b) => a + holdStates(css) + b)
  const extra = `<style>${STYLE}</style><script nonce="${nonce}">(${bridge.toString()})()</script>`
  const at = html.lastIndexOf('</body>')
  return at < 0 ? html + extra : html.slice(0, at) + extra + html.slice(at)
}
