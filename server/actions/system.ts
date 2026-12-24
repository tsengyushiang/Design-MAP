import { z } from 'zod'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { checkProject, messages } from '../services/check.ts'
import { listComponents } from '../services/components.ts'
import * as library from '../services/library.ts'
import { systemDiff, systemVersions } from '../services/system.ts'
import * as terminology from '../services/terminology.ts'
import * as tokens from '../services/tokens.ts'
import * as workspace from '../services/workspace.ts'
import { changeSystem, current, isOpen, projectDirs } from '../services/workspace.ts'
import { define, optional, summary, text } from './define.ts'

/** The design system, shared by all projects. Changes wait for a person to save them as a version. */
const agent = { mcp: true }
const number = z.coerce.number().int().positive()
const system = () => config.systemDir
const ALL = 'Shared by all projects.'

export const systemActions = {
  list_tokens: define(
    `Design tokens. The description of a token says when to use it. ${ALL}`,
    {},
    () => tokens.readTokens(system()),
    agent,
  ),
  add_token: define(
    `Add a token, such as --color-accent. ${ALL}`,
    { name: text, value: text, description: optional, summary },
    (a, source) => changeSystem(source, a.summary, (dir) => tokens.addToken(dir, a.name, a.value, a.description)),
    agent,
  ),
  update_token: define(
    `Change a token value, and its description if given. ${ALL}`,
    { name: text, value: text, description: optional, summary },
    (a, source) => changeSystem(source, a.summary, (dir) => tokens.writeToken(dir, a.name, a.value, a.description)),
    agent,
  ),
  save_tokens: define(
    `Replace tokens.yaml. ${ALL}`,
    { yaml: text, summary },
    (a, source) => changeSystem(source, a.summary, (dir) => tokens.saveYaml(dir, a.yaml, [dir, ...projectDirs()])),
    agent,
  ),
  add_font: define('Upload a font', { family: text, filename: text, data: text }, (a, source) =>
    changeSystem(source, undefined, (dir) => tokens.addFont(dir, a.family, a.filename, a.data)),
  ),

  get_terminology: define(
    `The words to use in screens, as YAML. ${ALL}`,
    {},
    () => terminology.readTerminology(system()),
    agent,
  ),
  save_terminology: define(
    `Replace terminology.yaml. ${ALL}`,
    { yaml: text, summary },
    (a, source) => changeSystem(source, a.summary, (dir) => terminology.saveTerminology(dir, a.yaml)),
    agent,
  ),

  list_components: define(
    'Components with their variants, states, usage notes, version and copies in the open project',
    {},
    () => listComponents(system(), isOpen() ? current() : null),
    agent,
  ),
  get_component: define(
    `A component's demo page, CSS and JS. ${ALL}`,
    { name: text },
    (a) => library.getComponent(a.name),
    agent,
  ),
  create_component: define(
    `Create a component: html is one element or a demo page with data-variant sections, plus css and js. Or give screen and elementId to make one from an element. ${ALL}`,
    {
      name: text,
      html: optional,
      css: optional,
      js: optional,
      description: optional,
      screen: optional,
      elementId: optional,
      summary,
    },
    (a, source) => library.createComponent(source, a),
    agent,
  ),
  insert_component: define(
    'Put a copy of a component on a screen, with its CSS and JS. words replaces its placeholder text: {"title": "…"} for the parts marked data-map-prop, or {"text": "…"} for a component that is one element. Returns the id the copy got (what opens it must use it) and the elements added with their keys. Keys are unique within a copy: copies share them, do not rename them; name an element by elementId',
    { name: text, screen: text, variant: optional, words: z.record(z.string(), z.string()).optional() },
    (a) => library.insertComponent(a.name, a.screen, a.variant, a.words),
    agent,
  ),
  update_component: define(
    `Change a component. Every page using it follows, IDs carried over by data-map-key. Parts left out stay. Returns warnings. ${ALL}`,
    { name: text, html: optional, css: optional, js: optional, description: optional, summary },
    ({ name, summary: said, ...parts }, source) => library.updateComponent(source, name, parts, said),
    agent,
  ),

  check_screens: define(
    'Everything wrong with the open project: design system, keys, relative paths, missing files, steps and comments that point at nothing',
    {},
    () =>
      Object.fromEntries(
        Object.entries(checkProject(system(), current())).map(([name, problems]) => [
          name,
          problems.map((p, i) => ({ ...p, message: messages(problems)[i] })),
        ]),
      ),
    agent,
  ),

  save_system_version: define('Save the changes to the design system as a version', { message: text }, (a) =>
    workspace.saveSystemVersion(a.message),
  ),
  discard_system_changes: define('Go back to the last saved version of the design system', {}, () =>
    workspace.discardSystemChanges(),
  ),
  list_system_versions: define('Versions of the design system', {}, () => systemVersions(system()), agent),
  get_system_version: define(
    'What changed in a version of the design system',
    { number },
    (a) => {
      const found = systemVersions(system()).find((v) => v.number === a.number)
      if (!found) throw new AppError('versionNotFound', {}, 404)
      return found
    },
    agent,
  ),
  get_system_diff: define(
    'The changed lines of tokens.yaml, terminology.yaml, base.css and components in a version; 0 for what is not saved yet',
    { number: z.coerce.number().int().nonnegative() },
    (a) => systemDiff(system(), a.number),
    agent,
  ),
  restore_system_version: define(
    'Restore the design system to a version. All projects follow; a person saves it as a new version',
    { number, summary },
    (a, source) => workspace.restoreSystemVersion(source, a.number, a.summary),
    agent,
  ),
}
