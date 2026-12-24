/** Data exchanged between the server and the web app. */
import type { STEP_TYPES, TRIGGERS } from './constants.ts'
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
}

/**
 * Where an element is. `id` is the data-map-id of the element, or of the nearest static parent
 * of one that JavaScript made. `item` and `key` then find it inside that parent.
 */
export interface Locator {
  id: string
  item?: string
  key?: string
  /** Last resort for an element without a key. May point at the wrong one. */
  selector?: string
  text?: string
}

export type Trigger = (typeof TRIGGERS)[number]
export type StepType = (typeof STEP_TYPES)[number]

/** One step of the usage guide. */
export interface Interaction {
  id: string
  from: string
  /** data-map-id of the element, or of its static parent. */
  element: string
  item?: string
  key?: string
  selector?: string
  trigger: Trigger
  /** The key to press, for keypress. */
  keyName?: string
  type: StepType
  /** The screen it leads to. Otherwise the screen itself. */
  to: string
  /** data-map-id of the modal that opens, on the same screen. */
  target?: string
  /** The expected result. */
  description: string
  /** Notes from building or analysis. */
  notes: string
  order: number
  /** What the element is, for people. Not stored. */
  elementTag?: string
  elementText?: string
  /** Points at something that is not there. Not stored. */
  broken?: boolean
}

export interface SiteMap {
  start: string
  screens: Screen[]
  interactions: Interaction[]
}

/** How a screen was brought into the state a comment is about. */
export interface Frozen {
  /** Clicks since the screen loaded. */
  trail: Locator[]
  hover?: Locator
  focus?: Locator
}

export interface Comment {
  id: string
  /** When it was made. Comments of earlier releases have none. */
  time?: string
  /** When it was marked done. */
  resolvedAt?: string
  /** The screen, or empty for a comment on a component. */
  screen: string
  elementId: string
  item?: string
  key?: string
  selector?: string
  elementText: string
  /** Elements the text points at, written in it as <label>. */
  refs?: CommentRef[]
  /** About the screen as a whole, not one element. */
  whole?: boolean
  /** A step of the usage guide the comment is about. */
  step?: string
  component?: string
  variant?: string
  /** `default`, or the held states, separated by spaces. */
  state: string
  frozen?: Frozen
  /** Version of the project the comment was made on, or of the component. */
  version: number
  viewport: string
  comment: string
  /** `open` until an agent takes it, then `resolved`. */
  status: string
  /** The screen or component shows the change. Not stored. */
  implemented?: boolean
  /** An agent has been told of it. */
  told?: boolean
  /** data-map-id of an element the change should look like. */
  reference?: string
}

export interface Version {
  number: number
  time: string
  source: string
  requests: string[]
  message?: string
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

export interface ComponentInfo {
  name: string
  version: number
  /** When to use it. */
  description: string
  classes: string[]
  variants: { id: string; title: string }[]
  /** The states that change how it looks. */
  states: string[]
  /** Copies in the open project. */
  copies: { screen: string; id: string; text: string }[]
}

/** One way a screen or the map is wrong. */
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
  /** What the person who saved it called it. */
  message?: string
  /** What differs from the version before. */
  items: SystemItem[]
}

export interface PendingChanges {
  items: SystemItem[]
  /** What agents said they changed. */
  summaries: string[]
}

export interface State {
  /** Screen name to the elements on it that start hidden. */
  hidden: Record<string, string[]>
  /** Screens of the open project that do not follow the design system. */
  violations: Record<string, Problem[]>
  systemVersions: SystemVersion[]
  /** Changes to the design system that are not a version yet. */
  systemPending: PendingChanges | null
  dataDir: string | null
  projects: string[]
  path: string | null
  name: string
  map: SiteMap
  tokens: Token[]
  tokensYaml: string
  terms: Term[]
  terminologyYaml: string
  comments: Comment[]
  componentComments: Comment[]
  components: ComponentInfo[]
  versions: Version[]
  /** The brief of the open project, and what was typed to agents about it. */
  brief: string
  prompts: PromptRecord[]
}

/** One message a person typed to an agent, and what came of it. */
export interface PromptRecord {
  id: string
  time: string
  /** As the agent passed it on. */
  prompt: string
  /** What the agent had said that the message answers: a "yes" means nothing without it. */
  replyingTo?: string
  /** Every tool call made for it. */
  calls: ToolCall[]
  /** The files that changed. */
  files: string[]
}

export interface ToolCall {
  time: string
  tool: string
  /** The file, screen, component or token it was about. */
  target?: string
  /** What the target is, in words, where its ID says nothing. */
  label?: string
  files?: string[]
}

export interface DiffLine {
  type: 'same' | 'added' | 'removed' | 'gap'
  text: string
}

export interface FileDiff {
  file: string
  lines: DiffLine[]
}

/** A tool call as the charts count it. */
export interface ActivityCall {
  time: string
  /** The record of the message it was made for. */
  message: string
  tool: string
  files: string[]
}

export interface CommentRef {
  /** Find an element inside the one with the id, as for a comment. */
  item?: string
  key?: string
  selector?: string
  id: string
  screen: string
  label: string
}
