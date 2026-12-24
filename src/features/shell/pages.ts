import type { ComponentType } from 'react'
import type { PageProps } from '../../api/types.ts'
import { BriefPage } from '../context/BriefPage.tsx'
import { ComponentsPage } from '../components/ComponentsPage.tsx'
import { ProjectComponentsPage } from '../components/ProjectComponentsPage.tsx'
import { ScreensPage } from '../screens/ScreensPage.tsx'
import { StatsPage } from '../stats/StatsPage.tsx'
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
    components: page(ProjectComponentsPage, 'components', 'projectComponents'),
    brief: page(BriefPage, 'brief'),
    stats: page(StatsPage, 'stats'),
  },
  /** The design system, which projects take a copy of. */
  system: {
    tokens: page(TokensPage, 'tokens'),
    terminology: page(TerminologyPage, 'terminology'),
    components: page(ComponentsPage, 'components'),
  },
} satisfies Record<string, Record<string, PageInfo>>

export type Area = keyof typeof AREAS

export const hrefOf = (area: Area, name: string) => (area === 'system' ? `#system/${name}` : `#${name}`)

export const AREA_HOME: Record<Area, string> = {
  project: hrefOf('project', 'screens'),
  system: hrefOf('system', 'tokens'),
}
