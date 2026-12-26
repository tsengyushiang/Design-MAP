/**
 * What of the layout of a page can be told in numbers. These functions run inside the page, in the
 * browser that measures, after the page is in the state asked for: each is sent as its source, so
 * nothing outside them is there but each other.
 */
import type { Finding, LayoutCode } from '../../shared/layout.ts'

/** As steps and states name elements: the key, with its item, or else the ID. */
export const nameOf = (el: Element): string => {
  const key = el.getAttribute('data-map-key')
  const item = el.closest('[data-map-item]')?.getAttribute('data-map-item')
  if (key) return item ? `${key}[${item}]` : key
  const id = el.getAttribute('data-map-id')
  const tag = el.tagName.toLowerCase()
  const kind = el.classList[0] ? `${tag}.${el.classList[0]}` : tag
  if (id) return `${kind} (${id})`
  return el.parentElement ? `${nameOf(el.parentElement)} > ${kind}` : kind
}

/** Where the parts many screens share are, to be compared between them. */
export const parts = () => {
  const found: Record<string, { x: number; y: number; width: number }> = {}
  const take = (kind: string, el: Element | null | undefined) => {
    if (!el || el.closest('[role=dialog], .modal') || !el.checkVisibility({ visibilityProperty: true })) return
    const { x, y, width, height } = el.getBoundingClientRect()
    if (width && height && x < innerWidth && x + width > 0)
      found[kind] ??= { x: Math.round(x), y: Math.round(y + scrollY), width: Math.round(width) }
  }
  const first = (selector: string) =>
    [...document.querySelectorAll(selector)].find((el) => el.checkVisibility({ visibilityProperty: true }))
  take('header', first('[data-component=topbar]'))
  take('back button', first('[data-map-key=back]'))
  take('nav', first('[data-component=nav], body > nav'))
  return found
}

/**
 * The page with more in it than the sample: long words without a space in the fields, entries sent
 * with its forms, and copies of repeated items. It changes the page, so it runs after `measure`.
 */
export const stress = async () => {
  const width = innerWidth
  const found: Finding[] = []
  const pause = () => new Promise((done) => setTimeout(done, 30))
  const seen = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  const LONG = `https://example.com/${'longaddress'.repeat(8)}`
  const WORD = 'unbrokentext'.repeat(4).slice(0, 40)

  /** A row that is meant to be swiped sideways, as stories are. */
  const strip = (el: Element) => {
    const style = getComputedStyle(el)
    return /auto|scroll/.test(style.overflowX) && style.display.includes('flex') && style.flexDirection === 'row'
  }
  /** How far each box scrolls sideways. A page or panel that only scrolls down should not at all. */
  const sideways = () => {
    const boxes = [document.scrollingElement!, ...document.body.querySelectorAll('*')]
    return new Map(
      boxes
        .filter((el) => el === document.scrollingElement || /auto|scroll/.test(getComputedStyle(el).overflowX))
        .filter((el) => seen(el) && !strip(el) && !el.matches('input, textarea, select'))
        .map((el) => [el, el.scrollWidth - el.clientWidth]),
    )
  }
  /** The narrowest element that sticks out to the right of the box, and is what makes it that wide. */
  const culprit = (box: Element) => {
    const edge = box === document.scrollingElement ? width : box.getBoundingClientRect().right
    const out = [...(box === document.scrollingElement ? document.body : box).querySelectorAll('*')].filter(
      (el) => seen(el) && el.getBoundingClientRect().right > edge + 1,
    )
    // Text that spills out of a box as wide as its place makes no element stick out: the box is named.
    const spills = [...box.querySelectorAll('*')].filter(
      (el) =>
        seen(el) &&
        el.clientWidth &&
        el.scrollWidth > el.clientWidth + 1 &&
        getComputedStyle(el).overflowX === 'visible',
    )
    const worst = out.find((el) => !out.some((other) => other !== el && el.contains(other))) ?? spills.at(-1)
    return worst ? nameOf(worst) : ''
  }
  const before = sideways()
  const told = new Set<Element>()
  const widened = (code: LayoutCode, params: Finding['params'] = {}) => {
    for (const [box, extra] of sideways()) {
      if (extra <= 1 || (before.get(box) ?? 0) > 1 || told.has(box)) continue
      told.add(box)
      const which = box === document.scrollingElement ? '' : nameOf(box)
      const from = culprit(box)
      found.push({ code, params: { ...params, box: which, px: Math.round(extra) }, ...(from && { from }) })
    }
  }

  // Entries sent with the forms that take text.
  const TEXT = 'textarea, input:not([type]), input[type=text], input[type=search], input[type=url]'
  const forms = [...document.querySelectorAll('form')].filter(
    (form) => seen(form) && !form.querySelector('input[type=password]') && [...form.querySelectorAll(TEXT)].some(seen),
  )
  for (const form of forms) {
    const fields = [...form.querySelectorAll<HTMLInputElement>(TEXT)].filter(seen)
    const added: Element[] = []
    const watch = new MutationObserver((changes) => {
      for (const node of changes.flatMap((c) => [...c.addedNodes])) {
        const el = node instanceof Element ? node : node.parentElement
        if (el && node.textContent?.includes('mapentry')) added.push(el)
      }
    })
    watch.observe(document.body, { childList: true, subtree: true })
    // More than a phone is tall of them.
    const SENT = 30
    for (let i = 0; i < SENT; i++) {
      for (const field of fields) {
        const text = `mapentry${i} ${i === SENT - 1 ? LONG : 'sample words'}`
        field.value = field.maxLength > 0 ? text.slice(0, field.maxLength) : text
        field.dispatchEvent(new Event('input', { bubbles: true }))
      }
      // One that has nothing to take it would leave the page.
      const sent = new SubmitEvent('submit', { bubbles: true, cancelable: true })
      form.dispatchEvent(sent)
      if (!sent.defaultPrevented) break
    }
    await pause()
    watch.disconnect()
    const newest = added.at(-1)
    // One that closed what it was written in is seen elsewhere, or nowhere on purpose.
    if (!newest || !newest.isConnected || !seen(newest)) continue
    // In a row that is swiped, what is off to the side is where it belongs.
    let row = newest.parentElement
    while (row && !strip(row)) row = row.parentElement
    if (row) continue
    const at = newest.getBoundingClientRect()
    const x = Math.min(Math.max(at.left + 8, 1), width - 1)
    const y = Math.min(Math.max(at.top + at.height / 2, 1), innerHeight - 1)
    const hit = document.elementFromPoint(x, y)
    const onScreen = at.top < innerHeight && at.bottom > 0 && !!hit && (newest.contains(hit) || hit.contains(newest))
    if (!onScreen) {
      const sent = { count: added.length, form: nameOf(form) }
      found.push(
        at.top >= innerHeight
          ? { code: 'newestBelow', params: { ...sent, px: Math.round(at.bottom - innerHeight) } }
          : at.bottom <= 0
            ? { code: 'newestAbove', params: sent }
            : { code: 'newestBehind', params: { ...sent, element: nameOf(hit!) } },
      )
    }
    widened('sentScrolls')
  }
  // Typed but not sent, as in a search field: what the page says back may not fit.
  widened('typedScrolls')

  // Rows of a list, each with a long word in place of its own text.
  const lists = new Map<Element, Element[]>()
  for (const row of document.querySelectorAll('[data-map-item], [data-component]')) {
    if (!seen(row) || row.closest('nav, [role=dialog], .modal') || row.matches('header, nav, form')) continue
    lists.set(row.parentElement!, [...(lists.get(row.parentElement!) ?? []), row])
  }
  for (const [list, rows] of lists) {
    const last = rows.at(-1)!
    const alike = rows.filter((row) => row.tagName === last.tagName && row.className === last.className)
    if (alike.length < 2 || strip(list)) continue
    for (let i = 0; i < 8; i++) {
      const copy = last.cloneNode(true) as Element
      const texts = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT)
      let longest: Node | undefined
      while (texts.nextNode()) {
        const node = texts.currentNode
        if ((node.textContent?.trim().length ?? 0) > (longest?.textContent?.trim().length ?? 1)) longest = node
      }
      if (longest) longest.textContent = WORD
      last.after(copy)
    }
    await pause()
    widened('rowsScroll', { length: WORD.length, row: nameOf(last) })
  }
  return found
}

export const measure = () => {
  const width = innerWidth
  const found: Finding[] = []
  const box = (el: Element) => el.getBoundingClientRect()
  const shown = (el: Element) => {
    const { width: w, height, left, right } = box(el)
    const seen = el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    return seen && w > 0 && height > 0 && right > 0 && left < width
  }
  const name = nameOf
  const inside = (x: number, y: number, el: Element) => {
    const hit = document.elementFromPoint(x, y)
    return !!hit && (el === hit || el.contains(hit))
  }
  /** Not under a dialog or a bar. */
  const reachable = (el: Element) => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
    const { left, top, width: w, height } = box(el)
    return inside(left + w / 2, top + height / 2, el)
  }

  const all = [...document.body.querySelectorAll<HTMLElement>('*')]
  const scrollers = [
    document.scrollingElement!,
    ...all.filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1),
  ]
  const places = scrollers.map((el) => el.scrollTop)
  const back = () => scrollers.forEach((el, i) => el.scrollTo({ top: places[i], behavior: 'instant' }))

  const BUTTON = 'button, input[type=button], input[type=submit], [role=button]'
  const buttons = all.filter((el) => el.matches(BUTTON) && shown(el))

  // A field narrower than a button beside it.
  const FIELD =
    'textarea, select, input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=hidden], [type=range], [type=file], [type=color])'
  for (const field of all.filter((el) => el.matches(FIELD) && shown(el))) {
    let container = field.closest('form') ?? field.parentElement!
    if (!container.querySelector(BUTTON)) container = container.parentElement ?? container
    const wider = buttons
      // A row of a list is a button the width of the page, not one beside the field.
      .filter((b) => container.contains(b) && !b.closest('li, [data-map-item]') && box(b).width > box(field).width + 1)
      .toSorted((a, b) => box(b).width - box(a).width)[0]
    if (wider && reachable(field))
      found.push({
        code: 'narrowField',
        params: {
          field: name(field),
          width: Math.round(box(field).width),
          button: name(wider),
          other: Math.round(box(wider).width),
        },
      })
  }
  back()

  // Bars across the page that stay where they are.
  const fixed = all.filter((el) => {
    const { position } = getComputedStyle(el)
    const stays = position === 'fixed' || position === 'sticky' || el.matches('nav, [role=navigation]')
    return stays && shown(el) && box(el).width >= width * 0.8 && box(el).height < innerHeight / 2
  })
  const bars = fixed.filter((el) => !fixed.some((other) => other !== el && other.contains(el)))
  const low = bars.filter((el) => box(el).top > innerHeight / 2).toSorted((a, b) => box(a).top - box(b).top)
  for (let i = 1; i < low.length; i++) {
    const [upper, lower] = [low[i - 1], low[i]]
    const space = box(lower).top - box(upper).bottom
    const bars = { upper: name(upper), lower: name(lower), px: Math.round(Math.abs(space)) }
    if (space <= -1) found.push({ code: 'barsOverlap', params: bars })
    else if (space >= 1 && space <= 64) found.push({ code: 'barsGap', params: bars })
  }

  // What a bar hides even when scrolled as far as it goes.
  const content = all.filter(
    (el) =>
      !bars.some((bar) => bar.contains(el) || el.contains(bar)) &&
      (el.matches(`${BUTTON}, a[href], input, textarea, select, img`) ||
        [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())),
  )
  const hidden = new Map<Element, Map<Element, number>>()
  for (const end of [true, false]) {
    for (const el of scrollers) el.scrollTo({ top: end ? el.scrollHeight : 0, behavior: 'instant' })
    for (const bar of bars) {
      const at = box(bar)
      // A bar below hides the end of what scrolls, one above the start.
      if (at.top + at.height / 2 > innerHeight / 2 !== end) continue
      for (const el of content) {
        if (!shown(el)) continue
        const own = box(el)
        const top = Math.max(own.top, at.top)
        const deep = Math.min(own.bottom, at.bottom) - top
        const left = Math.max(own.left, at.left)
        const across = Math.min(own.right, at.right) - left
        if (deep <= 2 || across <= 2 || !inside(left + across / 2, top + deep / 2, bar)) continue
        const under = hidden.get(bar) ?? new Map<Element, number>()
        hidden.set(bar, under.set(el, deep))
      }
    }
  }
  back()
  for (const [bar, under] of hidden) {
    for (const [el, deep] of [...under].slice(0, 3))
      found.push({ code: 'hiddenBehind', params: { element: name(el), px: Math.round(deep), bar: name(bar) } })
    if (under.size > 3) found.push({ code: 'moreHidden', params: { count: under.size - 3, bar: name(bar) } })
  }

  // Buttons that touch. Tabs of a navigation and rows of a list are meant to.
  const framed = buttons.filter((el) => {
    const style = getComputedStyle(el)
    const painted = !/^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor)
    return (painted || parseFloat(style.borderTopWidth) > 0) && !el.closest('nav, [role=tablist], [role=navigation]')
  })
  const touching: Finding[] = []
  for (const [i, a] of framed.entries()) {
    for (const b of framed.slice(i + 1)) {
      if (a.parentElement !== b.parentElement) continue
      const [p, q] = [box(a), box(b)]
      const across = Math.min(p.right, q.right) - Math.max(p.left, q.left)
      const down = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top)
      const beside = down > Math.min(p.height, q.height) / 2 && across > -0.5
      const stacked = across > Math.min(p.width, q.width) / 2 && down > -0.5 && Math.max(p.width, q.width) < width * 0.8
      if ((beside || stacked) && reachable(a)) {
        const over = beside ? across : down
        const pair = { a: name(a), b: name(b) }
        touching.push(
          over >= 0.5
            ? { code: 'buttonsOverlap', params: { ...pair, px: Math.round(over) } }
            : { code: 'buttonsNoSpace', params: pair },
        )
      }
    }
  }
  back()
  return [...found, ...touching.slice(0, 5)]
}
