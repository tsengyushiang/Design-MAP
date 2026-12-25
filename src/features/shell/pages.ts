import type { ComponentType } from 'react'
import type { PageProps } from '../../api/types.ts'
import { ComponentsPage } from '../components/ComponentsPage.tsx'
import { ProjectComponentsPage } from '../components/ProjectComponentsPage.tsx'
import { OverviewPage } from '../screens/OverviewPage.tsx'
import { ScreensPage } from '../screens/ScreensPage.tsx'
import { SpecPage } from '../spec/SpecPage.tsx'
import { StatsPage } from '../stats/StatsPage.tsx'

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
    overview: page(OverviewPage, 'overview'),
    screens: page(ScreensPage, 'screens'),
    components: page(ProjectComponentsPage, 'components', 'projectComponents'),
    spec: page(SpecPage, 'spec'),
    stats: page(StatsPage, 'stats'),
  },
  /** The design system, which projects take a copy of. */
  system: {
    components: page(ComponentsPage, 'components'),
  },
} satisfies Record<string, Record<string, PageInfo>>

export type Area = keyof typeof AREAS

export const hrefOf = (area: Area, name: string) => (area === 'system' ? `#system/${name}` : `#${name}`)

/** Where a project is made: the start page, with no project in view. */
export const NEW_PROJECT = '#new'

export const AREA_HOME: Record<Area, string> = {
  project: hrefOf('project', 'overview'),
  system: hrefOf('system', 'components'),
}
