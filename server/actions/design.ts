import { z } from 'zod'
import { STEP_TYPES, TRIGGERS } from '../../shared/constants.ts'
import { AppError } from '../lib/errors.ts'
import { messages } from '../services/check.ts'
import { createFeature } from '../services/files.ts'
import { deleteScreenComments, listComments, renameCommentScreen } from '../services/comments.ts'
import * as map from '../services/map.ts'
import * as screens from '../services/screens.ts'
import { screenPath } from '../services/screens.ts'
import { changedSince, snapshot } from '../services/snapshot.ts'
import { pagesLinking, pagesNamed } from '../services/spec.ts'
import { current } from '../services/workspace.ts'
import { define, optional, text } from './define.ts'

const agent = { mcp: true }

/** The fields of a step of the usage guide. */
const step = {
  item: optional.describe('data-map-item, for an element JavaScript makes'),
  key: optional.describe('data-map-key inside element, for an element JavaScript makes'),
  selector: optional.describe('CSS selector, only when there is no key'),
  trigger: z.enum(TRIGGERS).optional(),
  keyName: optional.describe('The key to press, for keypress'),
  to: optional.describe('The screen it leads to, for navigate'),
  target: optional.describe('data-map-key of the modal that opens, on the same screen, for open-modal'),
  description: optional.describe('The expected result, for a person following the steps'),
  notes: optional.describe('Notes from building or analysing'),
  order: z.number().optional(),
}

const saved = ({ interaction, problems }: ReturnType<typeof map.saveInteraction>) => ({
  interaction,
  warnings: messages(problems),
})

/** A step as add_interaction takes it: alone, or one of several. */
const added = z.object({
  from: optional,
  element: optional,
  type: z.enum(STEP_TYPES).optional(),
  ...step,
  items: z.array(z.string()).optional().describe('data-map-item values of repeated rows: a step for each'),
})

/** Adds several steps, all or none. What is given beside steps holds for each of them. */
function addSteps({ steps, ...shared }: z.infer<typeof added> & { steps?: z.infer<typeof added>[] }) {
  const root = current()
  const all = (steps ?? [{}]).flatMap((own) => {
    const { items, ...one } = { ...shared, ...own }
    return items?.length ? items.map((item) => ({ ...one, item })) : [one]
  })
  for (const { from, element, type } of all) {
    if (from === undefined || element === undefined || type === undefined) {
      throw new AppError('invalidInput', { detail: 'every step needs from, element and type' })
    }
  }
  const before = map.readMap(root)
  try {
    const results = all.map((one) => map.saveInteraction(root, one))
    return {
      ids: results.map((r) => r.interaction.id),
      warnings: messages(results.flatMap((r) => r.problems)),
    }
  } catch (error) {
    map.writeMap(root, before)
    throw error
  }
}

export const designActions = {
  create_screen: define(
    'Add a feature folder with its HTML, CSS and JS. Give html (a whole page, or what goes in its body), css and js to write them at once; the links to the CSS and the deferred JS are added. Without html: a template (blank, list or form), and the HTML it made is returned',
    { name: text, template: optional, html: optional, css: optional, js: optional },
    ({ name, ...given }) => createFeature(name, given),
    agent,
  ),
  rename_screen: define(
    'Rename a screen; its links, steps and comments follow. Returns the files it changed and warnings: fix them',
    { name: text, to: text },
    ({ name, to }) => {
      if (name === to) return
      const root = current()
      const before = snapshot(root)
      screens.renameScreen(root, name, to)
      if (listComments(root).length) renameCommentScreen(root, name, to)
      screens.syncScreens(root, root)
      screens.writeIndex(root)
      return { screen: to, files: changedSince(before, root), warnings: messages(pagesNamed(root, name)) }
    },
    agent,
  ),
  delete_screen: define(
    'Delete a screen with its files and comments, when the user asks for it',
    { name: text },
    ({ name }) => {
      screens.deleteScreen(current(), name)
      deleteScreenComments(current(), name)
      // A link to a screen still to be made is fine, so this is the moment to tell of one left behind.
      return { warnings: messages(pagesLinking(current(), screenPath(name))) }
    },
    agent,
  ),
  set_start: define('Set the first screen', { name: text }, (a) => map.setStart(current(), a.name), agent),

  get_map: define(
    'Screens and the steps of the usage guide, in order. broken marks a step that points at nothing. In a large project pass screen or group to get only those, with the steps leading to them',
    { screen: optional, group: optional },
    ({ screen, group }) => {
      const all = map.describeElements(current(), map.readMap(current()))
      if (!screen && !group) return all
      const screens = all.screens.filter(
        (s) => (!screen || s.id === screen) && (!group || s.group === group || s.group?.startsWith(`${group}/`)),
      )
      if (!screens.length) throw new AppError('screenNotFound', {}, 404)
      const ids = new Set(screens.map((s) => s.id))
      const interactions = all.interactions.filter((i) => ids.has(i.from))
      // The steps of other screens that lead here.
      const incoming = all.interactions.filter((i) => i.type === 'navigate' && ids.has(i.to) && !ids.has(i.from))
      return { start: all.start, screens, interactions, incoming }
    },
    agent,
  ),
  add_interaction: define(
    `Record a step of the usage guide. It only records: the project's JavaScript does the work. from: the screen. element: the data-map-key or data-map-id of what is acted on. type: ${STEP_TYPES.join(', ')}. Add all the steps of a change in one call, as steps; fields given beside it hold for each. Returns ids and warnings`,
    { ...added.shape, steps: z.array(added).min(1).optional() },
    (a) => addSteps(a),
    agent,
  ),
  update_interaction: define(
    'Change a step of the usage guide. Fields left out stay',
    { id: text, from: optional, element: optional, type: z.enum(STEP_TYPES).optional(), ...step },
    (a) => saved(map.saveInteraction(current(), a)),
    agent,
  ),
  delete_interaction: define('Remove a step', { id: text }, (a) => map.deleteInteraction(current(), a.id), agent),
}
