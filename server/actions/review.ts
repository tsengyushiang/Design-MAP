import { z } from 'zod'
import { config } from '../config.ts'
import * as comments from '../services/comments.ts'
import type { NewComponentComment } from '../services/comments.ts'
import { isOwn } from '../services/library.ts'
import { current, isOpen } from '../services/workspace.ts'
import { define, optional, text } from './define.ts'

const agent = { mcp: true }
const ids = z.array(z.string()).optional()
// Places the text of a request points at.
const refs = z
  .array(z.object({ id: text, screen: text, label: text, item: optional, key: optional, selector: optional }))
  .optional()
const locator = z.object({ id: text, item: optional, key: optional, selector: optional, text: optional })
const frozen = z.object({ trail: z.array(locator), hover: locator.optional(), focus: locator.optional() }).optional()

/** Where a request is kept: with the design system when it is about a component. */
const store = (id: string) => (comments.isComponentComment(id) ? config.systemDir : current())
/** A comment on a component goes where the component is from. */
const onComponent = <T extends NewComponentComment & { scope?: string }>(input: T) =>
  input.scope !== 'system' && (input.component === '~own' || isOwn(input.component))
    ? comments.addComponentComment(current(), input, 'p')
    : comments.addComponentComment(config.systemDir, input)

export const reviewActions = {
  list_comments: define(
    'Comments already taken, on the open project and on components. To take the waiting ones and do them, use get_prompt',
    {},
    (_, source) =>
      [...(isOpen() ? comments.listComments(current()) : []), ...comments.listComments(config.systemDir)].filter(
        // Agents receive a comment only by taking it, so that the app can show that it was.
        (c) => source !== 'mcp' || c.status === 'resolved',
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
      view: optional.describe('The declared state the screen was shown in'),
      component: optional,
      variant: optional,
      comment: text,
      state: optional.describe('default, or held states separated by spaces'),
      frozen: frozen.describe('How to bring the screen into that state again'),
      viewport: optional,
      reference: optional,
      refs,
      scope: optional.describe('"system" for a component seen in the design system'),
    },
    (a) => (a.component ? onComponent({ ...a, component: a.component }) : comments.addComment(current(), a)),
  ),
  // Not for agents: what was taken and what was carried out is seen, not claimed.
  update_comment_status: define('Set a request to open or resolved', { id: text, status: text }, (a) =>
    comments.updateComment(store(a.id), a.id, { status: a.status }),
  ),
  delete_comment: define('Delete a request', { id: text }, (a) => comments.deleteComment(store(a.id), a.id)),
  get_prompt: define(
    'Take the waiting comments of the user: the text of all of them, which then show as taken. Do every one; a comment shows as implemented once a changed element carries its id in data-map-rev',
    { ids },
    (a, source) => {
      const root = isOpen() ? current() : null
      // Looking and finding nothing is no error for an agent that checks now and then.
      if (source === 'mcp' && !a.ids?.length && !comments.waiting(root, config.systemDir).length) {
        return 'No comments are waiting'
      }
      return comments.getPrompt(root, config.systemDir, a.ids, source !== 'mcp')
    },
    agent,
  ),
}
