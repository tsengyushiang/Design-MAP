import { z } from 'zod'
import { config } from '../config.ts'
import * as comments from '../services/comments.ts'
import * as history from '../services/history.ts'
import { startRestore } from '../services/rounds.ts'
import { current, isOpen } from '../services/workspace.ts'
import { define, optional, text } from './define.ts'

const agent = { mcp: true }
const ids = z.array(z.string()).optional()
// Places the text of a request points at.
const refs = z
  .array(z.object({ id: text, screen: text, label: text, item: optional, key: optional, selector: optional }))
  .optional()
const number = z.coerce.number().int().positive()
const locator = z.object({ id: text, item: optional, key: optional, selector: optional, text: optional })
const frozen = z.object({ trail: z.array(locator), hover: locator.optional(), focus: locator.optional() }).optional()

/** Where a request is kept: with the design system when it is about a component. */
const store = (id: string) => (comments.isComponentComment(id) ? config.systemDir : current())

export const reviewActions = {
  list_comments: define(
    'Change requests on the open project and on components',
    {},
    (_, source) =>
      [...(isOpen() ? comments.listComments(current()) : []), ...comments.componentComments(config.systemDir)].filter(
        // What is still being reviewed is not for agents yet.
        (c) => source !== 'mcp' || c.status !== 'draft',
      ),
    agent,
  ),
  add_comment: define(
    'Add a change request: on a screen or an element of it, on a step (step), or on a variant of a component (component, variant, key)',
    {
      screen: optional,
      elementId: optional,
      item: optional,
      key: optional,
      selector: optional,
      text: optional,
      step: optional,
      component: optional,
      variant: optional,
      comment: text,
      state: optional.describe('default, or held states separated by spaces'),
      frozen: frozen.describe('How to bring the screen into that state again'),
      viewport: optional,
      reference: optional,
      refs,
    },
    (a) =>
      a.component
        ? comments.addComponentComment(config.systemDir, { ...a, component: a.component })
        : comments.addComment(current(), a),
    agent,
  ),
  submit_comments: define('Give reviewed requests to agents', { ids: z.array(z.string()) }, (a) =>
    a.ids.forEach((id) => comments.updateComment(store(id), id, { status: 'open' })),
  ),
  update_comment: define('Edit a request', { id: text, comment: text }, (a) =>
    comments.updateComment(store(a.id), a.id, { comment: a.comment }),
  ),
  // Not for agents: only the person who wrote a request says that it is done.
  update_comment_status: define('Set a request to draft, open, sent or resolved', { id: text, status: text }, (a) =>
    comments.updateComment(store(a.id), a.id, { status: a.status }),
  ),
  delete_comment: define('Delete a request', { id: text }, (a) => comments.deleteComment(store(a.id), a.id)),
  get_prompt: define(
    'Take the comments the user has submitted: the text of all of them, which are then marked sent. Do them all',
    { ids },
    (a, source) => {
      const root = isOpen() ? current() : null
      // Looking and finding nothing is no error for an agent that checks now and then.
      if (source === 'mcp' && !a.ids?.length && !comments.submitted(root, config.systemDir).length) {
        return 'No comments are waiting'
      }
      return comments.getPrompt(root, config.systemDir, a.ids, source !== 'mcp')
    },
    agent,
  ),

  list_versions: define('List versions', {}, () => history.listVersions(current()), agent),
  get_version: define(
    'What changed in a version, compared with base or with the one before',
    { number, base: z.coerce.number().int().nonnegative().optional() },
    (a) => history.compare(current(), a.number, a.base),
    agent,
  ),
  restore_version: define(
    'Restore a version as a new one',
    { number },
    (a) => {
      const before = history.listVersions(current()).at(-1)?.number ?? 1
      history.restore(current(), a.number)
      startRestore(current(), before, a.number)
    },
    agent,
  ),
}
