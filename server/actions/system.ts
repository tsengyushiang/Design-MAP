import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { writeAtomic } from '../lib/files.ts'
import { checkScreens } from '../services/compliance.ts'
import * as components from '../services/components.ts'
import { restoreSystem, STYLES_FILE, systemDiff, systemVersions } from '../services/system.ts'
import * as terminology from '../services/terminology.ts'
import * as tokens from '../services/tokens.ts'
import { changeSystem, current, isOpen, projectDirs } from '../services/workspace.ts'
import { define, optional, text } from './define.ts'

/** The design system, shared by all projects. Every change makes a version of it. */
const agent = { mcp: true }
const ids = z.array(z.string()).optional()
const number = z.coerce.number().int().positive()
const system = () => config.systemDir
const ALL = 'Shared by all projects.'

const componentPath = (name: string) => path.join(system(), 'components', `${name}.html`)

export const systemActions = {
  list_tokens: define(
    `Design tokens. The description of a token says when to use it. ${ALL}`,
    {},
    () => tokens.readTokens(system()),
    agent,
  ),
  add_token: define(
    `Add a token, such as --color-accent. ${ALL}`,
    { name: text, value: text, description: optional },
    (a, source) => changeSystem(source, (dir) => tokens.addToken(dir, a.name, a.value, a.description)),
    agent,
  ),
  update_token: define(
    `Change a token value, and its description if given. ${ALL}`,
    { name: text, value: text, description: optional },
    (a, source) => changeSystem(source, (dir) => tokens.writeToken(dir, a.name, a.value, a.description)),
    agent,
  ),
  save_tokens: define(
    `Replace tokens.yaml. ${ALL}`,
    { yaml: text },
    (a, source) => changeSystem(source, (dir) => tokens.saveYaml(dir, a.yaml, [dir, ...projectDirs()])),
    agent,
  ),
  add_font: define('Upload a font', { family: text, filename: text, data: text }, (a, source) =>
    changeSystem(source, (dir) => tokens.addFont(dir, a.family, a.filename, a.data)),
  ),

  get_terminology: define(
    `The words to use in screens, as YAML. ${ALL}`,
    {},
    () => terminology.readTerminology(system()),
    agent,
  ),
  save_terminology: define(
    `Replace terminology.yaml. ${ALL}`,
    { yaml: text },
    (a, source) => changeSystem(source, (dir) => terminology.saveTerminology(dir, a.yaml)),
    agent,
  ),

  get_styles: define(
    `The component styles (components.css). ${ALL}`,
    {},
    () => fs.readFileSync(path.join(system(), STYLES_FILE), 'utf8'),
    agent,
  ),
  save_styles: define(
    `Replace the component styles (components.css). ${ALL}`,
    { css: text },
    ({ css }, source) => {
      if (/<\/?[a-z]|javascript:|expression\(/i.test(css)) throw new AppError('noScript')
      changeSystem(source, (dir) => writeAtomic(path.join(dir, STYLES_FILE), css))
    },
    agent,
  ),

  list_components: define(
    'Shared components and their copies in the open project',
    {},
    () => components.listComponents(current()),
    agent,
  ),
  get_component: define(
    `Source of a component. ${ALL}`,
    { name: text },
    (a) => components.getComponent(system(), a.name),
    agent,
  ),
  create_component: define(
    `Make a component from an element. ${ALL}`,
    { screen: text, elementId: text, name: text },
    (a, source) => {
      if (fs.existsSync(componentPath(a.name))) throw new AppError('componentExists')
      components.createComponent(current(), a.screen, a.elementId, a.name)
      const html = components.getComponent(current(), a.name)
      changeSystem(source, () => writeAtomic(componentPath(a.name), html))
    },
    agent,
  ),
  insert_component: define(
    'Add a copy of a component to a screen',
    { name: text, screen: text },
    (a) => components.insertComponent(current(), a.name, a.screen),
    agent,
  ),
  update_component: define(
    'Update the copies in the open project. With html, also changes the component for all projects. Hand-edited copies are skipped unless their ids are in overwrite',
    { name: text, html: optional, overwrite: ids },
    (a, source) => {
      const { html } = a
      if (html !== undefined) {
        components.getComponent(system(), a.name)
        components.checkComponent(a.name, html, system())
        changeSystem(source, () => writeAtomic(componentPath(a.name), html))
        if (!isOpen()) return { updated: 0, skipped: [] }
      }
      return components.updateComponent(current(), a.name, undefined, a.overwrite)
    },
    agent,
  ),

  check_screens: define(
    'Screens of the open project that do not follow the design system, with the reasons',
    {},
    () => checkScreens(system(), current()),
    agent,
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
    'The changed lines of tokens.yaml, terminology.yaml, component styles and components in a version',
    { number },
    (a) => systemDiff(system(), a.number),
    agent,
  ),
  restore_system_version: define(
    'Restore the design system to a version, as a new one. All projects follow',
    { number },
    (a, source) => changeSystem(source, (dir) => restoreSystem(dir, a.number)),
    agent,
  ),
}
