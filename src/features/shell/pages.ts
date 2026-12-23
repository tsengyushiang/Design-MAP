import type { ComponentType } from 'react'
import type { PageProps } from '../../api/types.ts'
import { SystemComponentsPage } from '../components/SystemComponentsPage.tsx'
import { HistoryPage } from '../history/HistoryPage.tsx'
import { MapPage } from '../map/MapPage.tsx'
import { ScreensPage } from '../screens/ScreensPage.tsx'
import { SystemHistoryPage } from '../system/SystemHistoryPage.tsx'
import { TerminologyPage } from '../terminology/TerminologyPage.tsx'
import { TokensPage } from '../tokens/TokensPage.tsx'

export interface PageInfo {
  Component: ComponentType<PageProps>
  /** Translation keys under tabs and intro. */
  title: string
  intro: string
}

const page = (Component: ComponentType<PageProps>, name: string, intro = name): PageInfo => ({
  Component,
  title: `tabs.${name}`,
  intro: `intro.${intro}`,
})

/** The two areas of the app. Each has its own pages, in the order they are used. */
export const AREAS = {
  project: {
    screens: page(ScreensPage, 'screens'),
    history: page(HistoryPage, 'history'),
    map: page(MapPage, 'map'),
  },
  /** The design system, shared by all projects. */
  system: {
    tokens: page(TokensPage, 'tokens'),
    terminology: page(TerminologyPage, 'terminology'),
    components: page(SystemComponentsPage, 'components'),
    history: page(SystemHistoryPage, 'history', 'systemHistory'),
  },
} satisfies Record<string, Record<string, PageInfo>>

export type Area = keyof typeof AREAS

export const hrefOf = (area: Area, name: string) => (area === 'system' ? `#system/${name}` : `#${name}`)

export const AREA_HOME: Record<Area, string> = {
  project: hrefOf('project', 'screens'),
  system: hrefOf('system', 'tokens'),
}
