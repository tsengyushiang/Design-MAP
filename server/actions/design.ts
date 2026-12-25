import { z } from 'zod'
import { STEP_TYPES, TRIGGERS } from '../../shared/constants.ts'
import { messages } from '../services/check.ts'
import { deleteScreenComments, listComments, renameCommentScreen } from '../services/comments.ts'
import * as map from '../services/map.ts'
import * as screens from '../services/screens.ts'
import { screenPath } from '../services/screens.ts'
import { pagesLinking } from '../services/spec.ts'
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

export const designActions = {
  create_screen: define(
    'Add a feature folder with its HTML, CSS and JS. template: blank, list or form',
    { name: text, template: optional },
    (a) => {
      screens.createScreen(current(), a.name, a.template || undefined)
      screens.syncScreens(current(), current())
      return { file: screens.screenPath(a.name) }
    },
    agent,
  ),
  rename_screen: define(
    'Rename a screen; its links, steps and comments follow',
    { name: text, to: text },
    ({ name, to }) => {
      if (name === to) return
      screens.renameScreen(current(), name, to)
      if (listComments(current()).length) renameCommentScreen(current(), name, to)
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
    'Screens and the steps of the usage guide, in order. broken marks a step that points at nothing',
    {},
    () => map.describeElements(current(), map.readMap(current())),
    agent,
  ),
  add_interaction: define(
    `Record a step of the usage guide. It only records: the project's JavaScript does the work. from: the screen. element: the data-map-key or data-map-id of what is acted on. type: ${STEP_TYPES.join(', ')}`,
    { from: text, element: text, type: z.enum(STEP_TYPES), ...step },
    (a) => saved(map.saveInteraction(current(), a)),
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
