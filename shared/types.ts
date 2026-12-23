/** Data exchanged between the server and the web app. */
import type { REGION_TYPES } from './constants.ts'
import type { ErrorCode, ErrorParams } from './errors.ts'

export interface Token {
  /** When to use it. */
  description?: string
  name: string
  value: string
}

export interface Term {
  key: string
  /** Language code to the word to use. */
  words: Record<string, string>
  avoid: string[]
  note: string
}

export interface Screen {
  id: string
  file: string
  kind: 'page' | 'modal'
}

export type RegionType = (typeof REGION_TYPES)[number]

/** An element named for people. */
export interface Block {
  id: string
  tag: string
  text: string
}

export interface Interaction {
  id: string
  from: string
  element: string
  trigger: 'click'
  type: 'open-modal' | 'navigate' | RegionType
  /** The screen it leads to. For a change of blocks, the screen itself. */
  to: string
  /** data-map-ids of the blocks that change. */
  targets?: string[]
  description: string
  /** What the element is, for people. Not stored. */
  elementTag?: string
  elementText?: string
  targetBlocks?: Block[]
}

export interface SiteMap {
  start: string
  screens: Screen[]
  interactions: Interaction[]
}

export interface Comment {
  id: string
  screen: string
  elementId: string
  elementText: string
  /** Elements the text points at, written in it as <label>. */
  refs?: CommentRef[]
  /** About the screen as a whole, not one element. */
  whole?: boolean
  state: string
  version: number
  viewport: string
  comment: string
  status: string
  /** data-map-id of an element the change should look like. */
  reference?: string
  /** An agent has marked an element with this request since it was made. Not stored. */
  handled?: boolean
}

export interface Version {
  number: number
  time: string
  source: string
  requests: string[]
  hash: string
  /** Files that differ from the version before. */
  files: string[]
}

export interface ElementRef {
  id: string
  screen: string
  text: string
}

export interface VersionChange {
  number: number
  /** The version it is compared with. 0 when there is none. */
  base: number
  changed: ElementRef[]
  removed: ElementRef[]
  files: string[]
  revs: string[]
  /** Screens that exist in this version. */
  screens: string[]
  /** Screens of the version before. */
  previousScreens: string[]
}

export interface Component {
  name: string
  outdated: boolean
  copies: { screen: string; id: string; text: string; edited: boolean }[]
}

export interface ComponentUpdate {
  updated: number
  skipped: { screen: string; id: string; current: string; expected: string }[]
}

/** One way a screen goes against the design system. */
export interface Problem {
  code: ErrorCode
  params: ErrorParams
}

export interface SystemItem {
  kind: 'token' | 'term' | 'component' | 'font' | 'styles'
  name: string
  change: 'added' | 'changed' | 'removed'
}

export interface SystemVersion {
  number: number
  time: string
  source: string
  /** What differs from the version before. */
  items: SystemItem[]
}

export interface State {
  /** Screen name to the elements on it that start hidden. */
  hidden: Record<string, string[]>
  /** Screens of the open project that do not follow the design system. */
  violations: Record<string, Problem[]>
  systemVersions: SystemVersion[]
  /** Names of the components of the design system. */
  systemComponents: string[]
  dataDir: string | null
  projects: string[]
  path: string | null
  name: string
  map: SiteMap
  tokens: Token[]
  tokensYaml: string
  terms: Term[]
  terminologyYaml: string
  templates: string[]
  comments: Comment[]
  components: Component[]
  versions: Version[]
  rounds: Round[]
  allowed: string[]
}

export interface DiffLine {
  type: 'same' | 'added' | 'removed' | 'gap'
  text: string
}

export interface FileDiff {
  file: string
  lines: DiffLine[]
}

export interface RoundRequest {
  id: string
  screen: string
  text: string
}

export interface Round {
  number: number
  time: string
  requests: RoundRequest[]
  /** The saved versions the round starts from and ends at. */
  base: number
  end: number
  files: string[]
}

export interface CommentRef {
  id: string
  screen: string
  label: string
}
