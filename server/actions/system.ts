import { z } from 'zod'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { checkProject, messages } from '../services/check.ts'
import * as library from '../services/library.ts'
import { applySystem, contents, systemItems } from '../services/system.ts'
import * as terminology from '../services/terminology.ts'
import * as tokens from '../services/tokens.ts'
import { changeSystem, current, isOpen } from '../services/workspace.ts'
import { define, optional, text } from './define.ts'

/**
 * The design system, and the copy of it each project has. A project takes a change of the system
 * over when it is synced.
 */
const agent = { mcp: true }
const system = () => config.systemDir
const ALL = 'Changes the design system, not the copy a project has: that changes with sync_design_system.'
const OWN = 'For a value of one project alone use set_project_tokens.'
const scope = optional.describe('"system" for the design system itself rather than the copy of the project')
const part = z.enum(['html', 'css', 'js'])
/** Where reading looks: the project's copy, unless there is none or the system is asked for. */
const from = (asked?: string) => (asked === 'system' || !isOpen() ? system() : current())

export const systemActions = {
  list_tokens: define(
    "Design tokens of the project. The description of a token says when to use it; system is the design system's value where the project has its own",
    { scope },
    (a) => tokens.readTokens(from(a.scope)),
    agent,
  ),
  add_token: define(
    `Add a token, such as --color-accent. ${ALL}`,
    { name: text, value: text, description: optional },
    (a) => changeSystem((dir) => tokens.addToken(dir, a.name, a.value, a.description)),
    agent,
  ),
  update_token: define(
    `Change the value of a token, and its description if given; several at once as tokens, all or none. ${ALL} ${OWN}`,
    {
      name: optional,
      value: optional,
      description: optional,
      tokens: z
        .array(z.object({ name: text, value: text, description: optional }))
        .min(1)
        .optional(),
    },
    ({ tokens: several, name, value, description }) => {
      if (!several && (name === undefined || value === undefined)) {
        throw new AppError('invalidInput', { detail: 'name and value, or tokens' })
      }
      changeSystem((dir) => tokens.writeTokens(dir, several ?? [{ name: name!, value: value!, description }]))
    },
    agent,
  ),
  save_tokens: define(
    `Replace tokens.yaml. ${ALL} ${OWN}`,
    { yaml: text },
    (a) => changeSystem((dir) => tokens.saveYaml(dir, a.yaml, [dir])),
    agent,
  ),
  set_project_tokens: define(
    "Values of this project alone for tokens of the design system, such as its own --color-primary; remove takes back the design system's value. Kept by sync_design_system. Returns the project's own values",
    {
      values: z.array(z.object({ name: text, value: text })).optional(),
      remove: z.array(text).optional(),
    },
    (a) => {
      if (!a.values?.length && !a.remove?.length) throw new AppError('invalidInput', { detail: 'values or remove' })
      return tokens.setProjectTokens(current(), a.values ?? [], a.remove)
    },
    agent,
  ),
  get_terminology: define(
    'The words to use in screens, as YAML',
    { scope },
    (a) => terminology.readTerminology(from(a.scope)),
    agent,
  ),
  save_terminology: define(
    `Replace terminology.yaml. ${ALL}`,
    { yaml: text },
    (a) => changeSystem((dir) => terminology.saveTerminology(dir, a.yaml)),
    agent,
  ),

  list_components: define(
    'Components of the project with their variants, states, usage notes, version and copies. from tells whether the design system gave it or the project made it',
    { scope },
    (a) => library.components(a.scope),
    agent,
  ),
  get_component: define(
    "A component's demo page, CSS and JS; parts returns only those",
    { name: text, scope, parts: z.array(part).optional() },
    (a) => library.getComponent(a.name, a.scope, a.parts),
    agent,
  ),
  create_component: define(
    'Create a component of the project: html is one element or a demo page with data-variant sections, plus css and js. Or give screen and elementId to make one from an element. scope "system" adds it to the design system instead (html needed)',
    {
      name: text,
      html: optional,
      css: optional,
      js: optional,
      description: optional,
      screen: optional,
      elementId: optional,
      scope,
    },
    (a) => library.createComponent(a),
    agent,
  ),
  insert_component: define(
    'Put a copy of a component on a screen, with its CSS and JS. It goes at the end of <main>, or where into says (data-map-key, data-map-id or a CSS selector naming one element): position start or end (default) inside it, before or after beside it. attributes are set on the copy itself, such as data-map-item. words replaces its placeholder content: {"title": "…"} for the parts marked data-map-prop, or {"text": "…"} for a component that is one element. A value may be HTML (for an <img> it is its src); buttons it replaces must be kept in it (such as data-close). Returns the id the copy got (what opens it must use it) and the elements added with their keys. Keys are unique within a copy: copies share them, do not rename them; name an element by elementId',
    {
      name: text,
      screen: text,
      variant: optional,
      words: z.record(z.string(), z.string()).optional(),
      into: optional,
      position: z.enum(['start', 'end', 'before', 'after']).optional(),
      attributes: z.record(z.string(), z.string()).optional(),
    },
    ({ name, screen, ...given }) => library.insertComponent(name, screen, given),
    agent,
  ),
  update_component: define(
    'Change a component, IDs carried over by data-map-key. Parts left out stay. For a small change give edits instead of a whole part: each old must occur exactly once in that part, after the edits before it, or nothing changes. One the project made changes with its pages. One from the design system is changed there and reaches the project with sync_design_system. Returns warnings',
    {
      name: text,
      html: optional,
      css: optional,
      js: optional,
      description: optional,
      edits: z
        .array(z.object({ part, old: z.string().min(1), new: z.string() }))
        .min(1)
        .optional(),
    },
    ({ name, ...parts }) => library.updateComponent(name, parts),
    agent,
  ),

  delete_component: define(
    'Delete a component, when the user asks for it. One the project made has to be off its screens. One of the design system is deleted there; a project that uses it keeps it as its own at the next sync',
    { name: text },
    (a) => library.deleteComponent(a.name),
    agent,
  ),

  check_screens: define(
    'Everything wrong with the open project: its copy of the design system, keys, relative paths, missing files, steps and comments that point at nothing. layout: true also renders each screen and declared state at phone width and tells, in pixels, of a field narrower than a button beside it, gaps or overlaps between fixed bars and the nav, content hidden behind them and buttons with no space between. It also tries each page with more in it (long words, entries sent with its forms, more list rows: sideways scrolling, a newest entry out of view) and compares where header, back button and nav are between screens. It also lists what no declared state shows: elements that start hidden and texts the script of a screen writes. screen measures that one only, without the comparing',
    // The measuring takes time and a browser: the MCP route adds it to the answer.
    { layout: z.boolean().optional(), screen: optional },
    () =>
      Object.fromEntries(
        Object.entries(checkProject(current(), current())).map(([name, problems]) => [
          name,
          problems.map((p, i) => ({ ...p, message: messages(problems)[i] })),
        ]),
      ),
    agent,
  ),

  sync_design_system: define(
    'Give the project the design system as it is now: tokens, terminology, base styles, fonts and its components. The components the project made stay. Only when the user asks: it cannot be undone. Returns what changed and warnings: fix them',
    {},
    () => {
      const root = current()
      const before = contents(root)
      const kept = applySystem(system(), root)
      const problems = Object.values(checkProject(root, root)).flat()
      return {
        changed: systemItems(before, contents(root)),
        keptOwnComponents: kept,
        warnings: messages(problems),
      }
    },
    agent,
  ),
}
