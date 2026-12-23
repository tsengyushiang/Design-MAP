import { z } from 'zod'
import * as comments from '../services/comments.ts'
import * as history from '../services/history.ts'
import { current } from '../services/workspace.ts'
import { define, optional, text } from './define.ts'

const agent = { mcp: true }
const ids = z.array(z.string()).optional()
// Places the text of a request points at.
const refs = z.array(z.object({ id: text, screen: text, label: text })).optional()
const number = z.coerce.number().int().positive()

export const reviewActions = {
  list_comments: define('List change requests', {}, () => comments.listComments(current()), agent),
  add_comment: define(
    'Add a change request on an element',
    {
      screen: text,
      elementId: optional,
      comment: text,
      state: optional,
      viewport: optional,
      reference: optional,
      refs,
    },
    (a) => comments.addComment(current(), a),
    agent,
  ),
  update_comment: define('Edit a request', { id: text, comment: text }, (a) =>
    comments.updateComment(current(), a.id, { comment: a.comment }),
  ),
  update_comment_status: define(
    'Set a request to open, sent or resolved',
    { id: text, status: text },
    (a) => comments.updateComment(current(), a.id, { status: a.status }),
    agent,
  ),
  delete_comment: define('Delete a request', { id: text }, (a) => comments.deleteComment(current(), a.id)),
  get_prompt: define(
    'Prompt for open requests, or for the given ids',
    { ids },
    (a) => comments.getPrompt(current(), a.ids),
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
    (a) => history.restore(current(), a.number),
    agent,
  ),
}
