import { useState } from 'react'
import { stateQuery } from '../../../shared/state.ts'
import type { ScreenState } from '../../../shared/types.ts'
import { BOARD, stateChoice, type States } from './ViewToggles.tsx'

/**
 * Which state of the screen shows. It is part of the address of the preview, so that it is still
 * there when the page is loaded again.
 */
export function useStates(declared: Record<string, ScreenState[]> | undefined, screen: string) {
  const [chosen, setChosen] = useState({ screen, shown: '' })
  const states = declared?.[screen] ?? []
  const shown = chosen.screen === screen ? chosen.shown : ''
  const state = states.find((s) => stateChoice(s.name) === shown)
  const toggle: States = { states, shown, onShow: (next) => setChosen({ screen, shown: next }) }
  return {
    toggle,
    /** All states are shown side by side, in place of the preview. */
    board: shown === BOARD && states.length > 0,
    query: state ? stateQuery(state) : '',
    /** The name of the declared state shown, which a comment keeps. */
    view: state?.name,
    /** Shows a screen as a comment on it saw it. */
    showView: (on: string, view?: string) => setChosen({ screen: on, shown: view ? stateChoice(view) : '' }),
  }
}
