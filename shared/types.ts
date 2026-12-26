/** Data exchanged between the server and the web app. */
import type { STEP_TYPES, TRIGGERS } from './constants.ts'
import type { ErrorCode, ErrorParams } from './errors.ts'
import type { Finding } from './layout.ts'

export interface Token {
  /** The design system's value, where a project has one of its own. Empty when the system has none. */
  system?: string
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
  /** The <title> of its page, or else its id. */
  title: string
  /** Where the list of screens puts it, folders separated by "/". */
  group?: string
}

/** A place in a page as seen, in pixels from its top left corner. */
export interface Point {
  x: number
  y: number
}

export interface Box extends Point {
  width: number
  height: number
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
  /** The title of the screen a step leads to. */
  toTitle?: string
  /** The heading, or else the first words, of the repeated item the step is in. */
  itemText?: string
  /** Points at something that is not there. Not stored. */
  broken?: boolean
}

export interface SiteMap {
  start: string
  screens: Screen[]
  interactions: Interaction[]
  /** Screen name to the states declared for it. */
  states?: Record<string, ScreenState[]>
}

/** A way a screen can look. Elements are named by key, ID or "key[item]". */
export interface ScreenState {
  name: string
  /** Sample of what the page stores, in place of what it has stored, for this state alone. */
  storage?: Record<string, unknown>
  /** Follows the address of the page, as "#mine". */
  hash?: string
  /** Done in this order from a fresh page: a name is clicked, or a field is typed into. */
  click?: (string | { fill: string; value: string })[]
  /** Then these are taken out of sight, and these brought into it. */
  hide?: string[]
  show?: string[]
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
  /** The declared state the screen was shown in. */
  view?: string
  component?: string
  variant?: string
  /** `default`, or the held states, separated by spaces. */
  state: string
  frozen?: Frozen
  /** Version of the component the comment was made on. */
  version?: number
  /**
   * How things were when it was asked: for a screen, the elements carrying its ID; for a
   * component, the values of the tokens it uses.
   */
  baseline?: string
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

export interface ComponentInfo {
  name: string
  version: number
  /** When to use it. */
  description: string
  classes: string[]
  variants: { id: string; title: string }[]
  /** The states that change how it looks. */
  states: string[]
  /** In a project: whether it made the component itself or was given it. */
  from?: 'project' | 'system'
  /** Copies in the open project. */
  copies: { screen: string; id: string; text: string; variant?: string }[]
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
  /** A term: language to word, as it is now or, when removed, as it was. */
  words?: Record<string, string>
}

/** What the last message that changed how screens show did, for comparing before and after. */
export interface LastChange {
  /** File to whether it was there before; the others are as they were. */
  files: Record<string, boolean>
  /** Screen name to the states declared anew. */
  states: Record<string, string[]>
}

/** One thing measuring told of a screen, and the states it shows in: '' is as it starts. */
export interface LayoutProblem extends Finding {
  states: string[]
}

/** One state that renders differently, or was declared anew; '' is the screen as it starts. */
export interface ChangedState {
  name: string
  /** The message declared it, on a screen there was before. */
  added?: boolean
  /** It was declared, and shows nothing that was not there. */
  same?: boolean
  /** Keys of the elements that render differently, as the preview names them. */
  elements?: string[]
}

/** The screens and states that render differently than before the last message that changed any. */
export interface Changes {
  /** When that message was sent, and what its agent said it did. */
  time?: string
  summary?: string
  /** `made`: the message made the screen. */
  screens: { screen: string; made?: boolean; states: ChangedState[] }[]
  unchanged: number
  /** Could not be rendered. */
  failed: number
}

/** A hidden element, or a text of its script, that no declared state of a screen shows. */
export interface Uncovered {
  kind: 'element' | 'text'
  name: string
}

export interface State {
  /** Screen name to what no state of it shows, as measured of it as it is now. */
  uncovered: Record<string, Uncovered[]>
  lastChange?: LastChange
  /** Screen name to the layout problems measured on it as it is now. */
  layout: Record<string, LayoutProblem[]>
  /** Screens of the open project that do not follow the design system. */
  violations: Record<string, Problem[]>
  /** Differ whenever a file of the project, or of the design system, does. */
  revision: string
  systemRevision: string
  /** Page file to a value that differs only when what that page is shown with does. */
  pageRevisions: Record<string, string>
  /** Screen name to the page of the specification about it, and the screens still to be made. */
  specOf: Record<string, string>
  planned: { id: string; title: string }[]
  /** File to when an agent last changed it, from all messages: the state holds the calls of few. */
  changed: Record<string, string>
  renames: Rename[]
  /** When a call for the open project last failed, or an empty string. */
  failedAt: string
  /** That call, or null. */
  failure: Failure | null
  dataDir: string | null
  projects: string[]
  path: string | null
  name: string
  map: SiteMap
  tokens: Token[]
  terms: Term[]
  comments: Comment[]
  componentComments: Comment[]
  /** The components the open project made itself, and the comments on them. */
  projectComponents: ComponentInfo[]
  projectComponentComments: Comment[]
  components: ComponentInfo[]
  /** The pages of the specification, and what was typed to agents about the project. */
  spec: SpecFile[]
  prompts: PromptRecord[]
  /** The same for the design system: what was done to it, whichever project the agent named. */
  systemPrompts: PromptRecord[]
  systemFailure: Failure | null
  /** What the design system has that the project's copy does not: it takes it over when synced. */
  behind: SystemItem[]
  /** Words to avoid that screens and pages of the specification still show. */
  avoided: { file: string; word: string; use: string }[]
}

export interface SpecFile {
  file: string
  /** The title of the page. */
  title: string
  /** It links to a screen that is not made yet. */
  planned?: boolean
}

/** One message a person typed to an agent, and what came of it. */
export interface PromptRecord {
  id: string
  time: string
  /** As the agent passed it on. */
  prompt: string
  /** What the agent had said that the message answers: a "yes" means nothing without it. */
  replyingTo?: string
  /** The turn it was sent under, which its later calls pass. */
  turn?: string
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
  /** The new name, when the call renamed the target. */
  to?: string
  files?: string[]
  /** Characters the call returned. Calls of earlier releases have none. */
  size?: number
  /** A read asked for a part only. */
  narrowed?: boolean
  /** How long the agent waited, in milliseconds. */
  ms?: number
  /** The layout of the screens was measured. */
  layout?: boolean
  /** Set on a report of one part, with more of the message to follow. */
  more?: boolean
  /** IDs of the screen elements the call added or changed. */
  elements?: string[]
  /** Screen states the call declared or changed. */
  states?: string[]
  /** The comments that showed as implemented with this call. */
  comments?: string[]
  /** Set when the call was about the design system, with the files of it that changed. */
  system?: string[]
  /** Why it failed. Such a call changed nothing, and is told only to the app. */
  error?: string
  /** What a sync brought from the design system to the project. */
  synced?: SystemItem[]
}

/** A screen an agent gave another name. */
export interface Rename {
  from: string
  to: string
  time: string
}

/** A tool call as the charts count it. */
export interface ActivityCall {
  time: string
  size?: number
  narrowed?: boolean
  ms?: number
  layout?: boolean
  /** The record of the message it was made for. */
  message: string
  /** The message itself, and what it answered. */
  prompt: string
  replyingTo?: string
  tool: string
  /** What the call was about, as in the record of its message. */
  target?: string
  label?: string
  files: string[]
}

/** A call of an agent that was refused or broke. It is not one of the calls the charts count. */
export interface Failure {
  time: string
  tool: string
  target?: string
  error: string
  /** The message it was made for, as far as the call said. */
  prompt: string
  replyingTo?: string
}

/** A failure with the record of the message it belongs to. */
export interface ActivityFailure extends Failure {
  message: string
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
