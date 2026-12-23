import * as map from '../services/map.ts'
import { deleteScreenComments, listComments, renameCommentScreen } from '../services/comments.ts'
import * as screens from '../services/screens.ts'
import { changeSystem, current } from '../services/workspace.ts'
import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.ts'
import { writeAtomic } from '../lib/files.ts'
import { STYLES_FILE } from '../services/system.ts'
import { z } from 'zod'
import { define, optional, text } from './define.ts'

const agent = { mcp: true }
const targets = z.array(z.string()).optional()
const HIDDEN_RULE = '[hidden] { display: none !important; }'

/** A class such as .field would otherwise show a hidden block, here and in the finished site. */
function keepHiddenBlocksHidden(source: string) {
  const file = path.join(config.systemDir, STYLES_FILE)
  const styles = fs.readFileSync(file, 'utf8')
  if (/\[hidden\]/.test(styles)) return
  changeSystem(source, () => writeAtomic(file, `${styles.trimEnd()}\n\n${HIDDEN_RULE}\n`))
}

export const designActions = {
  create_screen: define(
    'Add a screen. kind: page or modal. template: blank, list, form or a saved one',
    { name: text, kind: optional, template: optional },
    (a) => screens.createScreen(current(), a.name, a.kind || undefined, a.template || undefined),
    agent,
  ),
  rename_screen: define('Rename a screen', { name: text, to: text }, ({ name, to }) => {
    if (name === to) return
    screens.renameScreen(current(), name, to)
    if (listComments(current()).length) renameCommentScreen(current(), name, to)
  }),
  duplicate_screen: define('Copy a screen', { name: text, to: text }, (a) =>
    screens.duplicateScreen(current(), a.name, a.to),
  ),
  delete_screen: define('Delete a screen', { name: text }, ({ name }) => {
    screens.deleteScreen(current(), name)
    deleteScreenComments(current(), name)
  }),
  set_kind: define(
    'Set page or modal',
    { name: text, kind: text },
    (a) => map.setKind(current(), a.name, a.kind),
    agent,
  ),
  set_start: define('Set the first screen', { name: text }, (a) => map.setStart(current(), a.name), agent),
  save_template: define('Save a screen as a template', { screen: text, name: text }, (a) =>
    screens.saveTemplate(current(), a.screen, a.name),
  ),

  get_map: define('Screens and how they connect', {}, () => map.readMap(current()), agent),
  add_interaction: define(
    'What a click on an element does. type open-modal or navigate: give the screen in to. type show, hide or toggle: give the data-map-ids of blocks on the same screen in targets. An element can have several, such as show and hide for tabs',
    { from: text, element: text, type: text, to: optional, targets, description: optional },
    (a, source) => {
      const saved = map.saveInteraction(current(), a as Parameters<typeof map.saveInteraction>[1])
      if (saved.targets) keepHiddenBlocksHidden(source)
      return saved
    },
    agent,
  ),
  update_interaction: define(
    'Change an interaction',
    { id: text, from: optional, element: optional, type: optional, to: optional, targets, description: optional },
    (a, source) => {
      const saved = map.saveInteraction(current(), a as Parameters<typeof map.saveInteraction>[1])
      if (saved.targets) keepHiddenBlocksHidden(source)
      return saved
    },
    agent,
  ),
  set_region_actions: define(
    'Replace which blocks a click on one element shows, hides or toggles',
    { screen: text, element: text, show: targets, hide: targets, toggle: targets, description: optional },
    ({ screen, element, description, ...lists }, source) => {
      map.setRegionActions(current(), screen, element, lists, description)
      keepHiddenBlocksHidden(source)
    },
  ),
  set_hidden: define(
    'Hide a block until an interaction shows it, or stop hiding it',
    { screen: text, elementId: text, hidden: z.boolean() },
    (a, source) => {
      screens.setHidden(current(), a.screen, a.elementId, a.hidden)
      if (a.hidden) keepHiddenBlocksHidden(source)
    },
    agent,
  ),
  delete_interaction: define(
    'Remove an interaction',
    { id: text },
    (a) => map.deleteInteraction(current(), a.id),
    agent,
  ),
}
