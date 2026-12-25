import { useEffect, useLayoutEffect, useState, type CSSProperties, type FocusEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { PageProps } from '../../api/types.ts'
import { Divider, useShare } from '../../components/Divider.tsx'
import { useNarrow } from '../../components/useNarrow.ts'
import { ChangedMark } from './ChangedMark.tsx'
import { LiveLine } from './LiveLine.tsx'
import { OverviewPreview } from './OverviewPreview.tsx'
import { screenHref } from '../shell/address.ts'
import { renamed } from './renamed.ts'
import { stepCodes, useStepText } from './stepText.ts'
import { useChanged } from './useChanged.ts'
import { usePanZoom } from './usePanZoom.ts'

interface Card {
  id: string
  title: string
  group: string
  made: boolean
}

/** Per project, the card picked last. */
const lastPicked = new Map<string | null, string>()

/**
 * From one card to another. Offsets are those before the map is scaled. `lane` keeps arcs under one
 * row apart.
 */
function arrow(a: HTMLElement, b: HTMLElement, lane: number): string {
  const middle = (el: HTMLElement) => el.offsetLeft + el.offsetWidth / 2
  const bottom = (el: HTMLElement) => el.offsetTop + el.offsetHeight
  if (a.offsetTop === b.offsetTop) {
    const y = a.offsetTop + 24
    // Neighbours are joined straight; others under the cards between them.
    if (b.previousElementSibling === a) return `M${a.offsetLeft + a.offsetWidth} ${y}H${b.offsetLeft}`
    const under = Math.max(bottom(a), bottom(b)) + 12 + (lane % 4) * 7
    return `M${middle(a)} ${bottom(a)}C${middle(a)} ${under} ${middle(b)} ${under} ${middle(b)} ${bottom(b)}`
  }
  const down = b.offsetTop > a.offsetTop
  // Straight down from the first of a row would pass behind the cards between: by the left side.
  if (down && !a.previousElementSibling && !b.previousElementSibling) {
    const left = a.offsetLeft - 24
    return `M${a.offsetLeft} ${a.offsetTop + 24}H${left}V${b.offsetTop + 24}H${b.offsetLeft}`
  }
  const from = down ? bottom(a) : a.offsetTop
  const to = down ? b.offsetTop : bottom(b)
  const half = (from + to) / 2
  return `M${middle(a)} ${from}C${middle(a)} ${half} ${middle(b)} ${half} ${middle(b)} ${to}`
}

/** The whole project at once: a row for each folder, and where the links lead. */
export function OverviewPage({ state, act }: PageProps) {
  const { t } = useTranslation()
  const words = useStepText()
  /** The card picked, which the preview beside the map shows, and the card pointed at. */
  const [picked, setPicked] = useState(() => lastPicked.get(state.path) ?? '')
  const [lit, setLit] = useState('')
  /** Whether the steps are marked: the frames on the screen beside the map, and the letters here. */
  const [marked, setMarked] = useState(true)
  const there = (id: string) => state.map.screens.some((s) => s.id === id) || state.planned.some((p) => p.id === id)
  const wanted = picked && !there(picked) ? renamed(state.renames, picked) : picked
  const shown = there(wanted) ? wanted : ((state.map.start || state.map.screens[0]?.id) ?? '')
  const changed = useChanged(state.path, state.changed, shown && `features/${shown}/`)
  // Kept by name, so that a rename is followed and coming back from another tab finds it.
  useEffect(() => {
    lastPicked.set(state.path, shown)
    if (picked && picked !== shown) setPicked(shown)
  }, [state.path, shown, picked])
  // The arrows told of: of the card pointed at, or else of the one picked.
  const focus = lit || shown
  const { box, map: canvas, drag, fit, reveal, whole, style } = usePanZoom(state.path)
  const narrow = useNarrow()
  // Stacked, the panes have shares of their own.
  const [share, setShare] = useShare(narrow ? 'overview-narrow' : 'overview', narrow ? 35 : 50)
  const [paths, setPaths] = useState<string[]>([])

  const { screens, interactions } = state.map
  const cards: Card[] = screens.map((s) => ({ id: s.id, title: s.title, group: s.group ?? '', made: true }))
  // Screens the specification tells of that are still to be made come in a row of their own.
  const rows = [...new Set(cards.map((c) => c.group))].map((group) => cards.filter((c) => c.group === group))
  if (state.planned.length) rows.push(state.planned.map((p) => ({ ...p, group: '', made: false })))

  // The screens are in the order they are met: a link to an earlier one leads back.
  const order = new Map(screens.map((s, i) => [s.id, i]))
  const onward = interactions.filter(
    (i) => i.type === 'navigate' && (order.get(i.to) ?? -1) > (order.get(i.from) ?? Infinity),
  )
  const edges = [...new Set(onward.map((i) => JSON.stringify([i.from, i.to])))]
  const ends = edges.map((edge) => JSON.parse(edge) as [string, string])
  // Only the screen beside the map has its letters in sight.
  const codes = stepCodes(interactions, shown)
  /** The steps from the screen shown to another: their letters, told at the other one. */
  const said = (id: string) =>
    marked && focus === shown && id !== shown
      ? interactions.filter((i) => i.type === 'navigate' && i.from === shown && i.to === id)
      : []
  const light = (id: string) => (e: FocusEvent) => e.target.matches(':focus-visible') && setLit(id)
  const shape = JSON.stringify([rows.map((row) => row.map((c) => [c.id, c.title])), edges])

  useLayoutEffect(() => {
    const draw = () => {
      const map = canvas.current!
      const card = new Map([...map.querySelectorAll<HTMLElement>('[data-screen]')].map((el) => [el.dataset.screen, el]))
      const [, wanted] = JSON.parse(shape) as [unknown, string[]]
      // Each arc under a row takes the first depth no arc it overlaps has.
      const arcs: { row: number; from: number; to: number; lane: number }[] = []
      setPaths(
        wanted.map((edge) => {
          const [from, to] = JSON.parse(edge) as [string, string]
          const a = card.get(from)!
          const b = card.get(to)!
          let lane = 0
          if (a.offsetTop === b.offsetTop && b.previousElementSibling !== a) {
            const arc = { row: a.offsetTop, from: a.offsetLeft, to: b.offsetLeft, lane }
            const [low, high] = [Math.min(arc.from, arc.to), Math.max(arc.from, arc.to)]
            const taken = new Set(
              arcs
                .filter((c) => c.row === arc.row && Math.min(c.from, c.to) < high && Math.max(c.from, c.to) > low)
                .map((c) => c.lane),
            )
            while (taken.has(lane)) lane++
            arcs.push({ ...arc, lane })
          }
          return arrow(a, b, lane)
        }),
      )
      fit()
    }
    const watch = new ResizeObserver(draw)
    watch.observe(box.current!)
    watch.observe(canvas.current!)
    draw()
    return () => watch.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- they work on refs alone
  }, [shape])

  // The card shown is never left out of sight, as after a link in the preview led to it.
  const drawn = paths.length > 0
  useEffect(() => {
    reveal(canvas.current?.querySelector(`[data-screen="${CSS.escape(shown)}"]`))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- they work on refs alone
  }, [shown, drawn])

  return (
    <main className="split" style={{ '--share': `${share}%` } as CSSProperties}>
      {/* What the agent does lies over the map, not in it: its window is not to drag the map. */}
      <div className="overview-frame">
        {(state.prompts.length > 0 || state.failure) && (
          <div className="overview-live">
            <LiveLine
              state={state}
              act={act}
              comments={state.comments.filter((c) => !c.screen.startsWith('spec/'))}
              screen={shown}
              onShow={(c) => (location.hash = screenHref(c.screen))}
            />
          </div>
        )}
        <div className="overview" ref={box} {...drag}>
          <button className="overview-fit" onClick={whole}>
            {t('screens.fit')}
          </button>
          <div className="overview-map" ref={canvas} style={style}>
            <svg aria-hidden="true">
              <defs>
                <marker
                  id="overview-arrow"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto"
                >
                  <path d="M0 0 8 4 0 8z" />
                </marker>
                <marker
                  id="overview-arrow-lit"
                  className="lit"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto"
                >
                  <path d="M0 0 8 4 0 8z" />
                </marker>
              </defs>
              {paths.map((d, i) => {
                const on = ends[i]?.includes(focus)
                return (
                  <path
                    key={i}
                    className={on ? 'overview-edge lit' : 'overview-edge faded'}
                    d={d}
                    markerEnd={on ? 'url(#overview-arrow-lit)' : 'url(#overview-arrow)'}
                  />
                )
              })}
            </svg>
            {rows.map((row) => (
              <section key={`${row[0].made}:${row[0].group}`}>
                {row[0].group && <h3>{row[0].group}</h3>}
                <div className="overview-row">
                  {row.map((c) => {
                    const steps = said(c.id)
                    return (
                      <div
                        key={c.id}
                        data-screen={c.id}
                        className={['overview-card', !c.made && 'planned', c.id === shown && 'selected']
                          .filter(Boolean)
                          .join(' ')}
                        onMouseEnter={() => setLit(c.id)}
                        onMouseLeave={() => setLit('')}
                      >
                        <button
                          className="ghost"
                          title={c.id}
                          onFocus={(e) => {
                            light(c.id)(e)
                            reveal(e.currentTarget)
                          }}
                          onBlur={() => setLit('')}
                          aria-current={c.id === shown ? 'true' : undefined}
                          onClick={() => setPicked(c.id)}
                        >
                          {c.title}
                          {changed(`features/${c.id}/`) && <ChangedMark />}
                          {!c.made && <small>{t('screens.notMade')}</small>}
                        </button>
                        {/* At the other end of each arrow, so that no two lie on each other. */}
                        {steps.length > 0 && (
                          <span
                            className="overview-step"
                            title={steps.map((i) => `${codes.get(i.id)} ${words(i).action}`).join('\n')}
                          >
                            {steps.map((i) => codes.get(i.id)).join(' ')}
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
      <Divider share={share} onShare={setShare} stacked={narrow} />
      {shown && (
        <OverviewPreview state={state} screen={shown} onScreen={setPicked} marked={marked} onMarked={setMarked} />
      )}
    </main>
  )
}
