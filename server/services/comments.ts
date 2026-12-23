import { STATES, STATUSES } from '../../shared/constants.ts'
import type { Comment, CommentRef, Version } from '../../shared/types.ts'
import { AppError } from '../lib/errors.ts'
import fs from 'node:fs'
import path from 'node:path'
import { readJson, writeJson } from '../lib/files.ts'
import { attr, bodyElements, textOf } from '../lib/html.ts'
import { listVersions } from './history.ts'
import { describeElements, readMap } from './map.ts'
import { startRound } from './rounds.ts'
import { screenNames } from './screens.ts'

const file = (root: string) => path.join(root, '.map', 'comments.json')
export const listComments = (root: string) => readJson<Comment[]>(file(root), [])
const save = (root: string, comments: Comment[]) => writeJson(file(root), comments)

function find(comments: Comment[], id: string): Comment {
  const found = comments.find((c) => c.id === id)
  if (!found) throw new AppError('requestNotFound', { id })
  return found
}

const latestVersion = (root: string) => listVersions(root).at(-1)?.number ?? 1

export function addComment(
  root: string,
  input: {
    screen: string
    /** Left out for a request about the whole screen, or for new screens. */
    elementId?: string
    comment: string
    state?: string
    viewport?: string
    reference?: string
    refs?: CommentRef[]
  },
): Comment {
  if (!screenNames(root).includes(input.screen)) throw new AppError('screenNotFound')
  const source = fs.readFileSync(path.join(root, 'screens', `${input.screen}.html`), 'utf8')
  const elements = bodyElements(source)
  // The first element of the body is the body itself.
  const element = input.elementId ? elements.find((e) => attr(e, 'data-map-id') === input.elementId) : elements[0]
  const elementId = element && attr(element, 'data-map-id')
  if (!element || !elementId) throw new AppError('elementNotOnScreen')
  const whole = element === elements[0]
  if (!input.comment?.trim()) throw new AppError('emptyComment')
  const state = input.state || 'default'
  if (!(STATES as readonly string[]).includes(state)) throw new AppError('unknownState')
  const comments = listComments(root)
  const comment = {
    id: `r${Math.max(0, ...comments.map((c) => Number(c.id.slice(1)))) + 1}`,
    screen: input.screen,
    elementId,
    elementText: whole ? '' : textOf(element).slice(0, 60),
    ...(whole && { whole }),
    state,
    version: latestVersion(root),
    viewport: input.viewport || '1440x900',
    comment: input.comment.trim(),
    status: 'open',
    ...(input.reference && { reference: input.reference }),
    ...(input.refs?.length && { refs: input.refs }),
  }
  save(root, [...comments, comment])
  return comment
}

/**
 * Flags unresolved requests that an agent has worked on: an element on their screen carries
 * the request ID, and it got it in a version made after the request. The version check keeps
 * a reused ID from matching the mark of a deleted request.
 */
export function withHandled(root: string, comments: Comment[], versions: Pick<Version, 'number' | 'requests'>[]) {
  const marks = new Map<string, Set<string | undefined>>()
  const marksOn = (screen: string) => {
    let found = marks.get(screen)
    if (!found) {
      const file = path.join(root, 'screens', `${screen}.html`)
      const source = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
      found = new Set(bodyElements(source).map((e) => attr(e, 'data-map-rev')))
      marks.set(screen, found)
    }
    return found
  }
  return comments.map((c) => {
    const handled =
      c.status !== 'resolved' &&
      marksOn(c.screen).has(c.id) &&
      versions.some((v) => v.number > c.version && v.requests.includes(c.id))
    return handled ? { ...c, handled } : c
  })
}

export function updateComment(root: string, id: string, change: { comment?: string; status?: string }) {
  const comments = listComments(root)
  const comment = find(comments, id)
  if (change.status !== undefined) {
    if (!(STATUSES as readonly string[]).includes(change.status))
      throw new AppError('badStatus', { statuses: STATUSES.join(', ') })
    comment.status = change.status
  }
  const text = change.comment?.trim()
  const reworded = !!text && text !== comment.comment
  if (text) comment.comment = text
  // Reopening or rewording asks again: only work done from now on counts as handling it.
  if (reworded || change.status === 'open') {
    comment.status = 'open'
    comment.version = latestVersion(root)
  }
  save(root, comments)
  return comment
}

export const deleteComment = (root: string, id: string) =>
  save(
    root,
    listComments(root).filter((c) => c.id !== id),
  )

/** What clicks do on a screen, so that the change keeps it working. */
function behaviour(root: string, screen: string): string {
  const links = describeElements(root, readMap(root)).interactions.filter((i) => i.from === screen)
  if (!links.length) return ''
  const name = (id: string, text?: string) => `data-map-id="${id}"${text ? ` ("${text}")` : ''}`
  const lines = links.map((i) => {
    const result = i.targetBlocks
      ? `${i.type} ${i.targetBlocks.map((b) => name(b.id, b.text)).join(', ')}`
      : `${i.type} screens/${i.to}.html`
    return `- click ${name(i.element, i.elementText)}: ${result}${i.description ? `. ${i.description}` : ''}`
  })
  return `\n\nInteractions on this screen (from map.json; blocks with the hidden attribute start hidden):\n${lines.join('\n')}`
}

/** The text handed to an agent. The requests in it are marked as sent. */
export function getPrompt(root: string, ids?: string[]): string {
  const comments = listComments(root)
  const chosen = ids?.length ? ids.map((id) => find(comments, id)) : comments.filter((c) => c.status === 'open')
  if (!chosen.length) throw new AppError('noOpenRequests')
  const version = latestVersion(root)
  const blocks = [...new Set(chosen.map((c) => c.screen))].map((screen) => {
    const requests = chosen
      .filter((c) => c.screen === screen)
      .map(
        (c) => `Request ${c.id} (viewport ${c.viewport})
${c.whole ? 'About: the whole screen' : `Element: data-map-id="${c.elementId}" ("${c.elementText}"), state: ${c.state}`}
Change: ${c.comment}${(c.refs ?? []).map((r) => `\n<${r.label}> is data-map-id="${r.id}" in screens/${r.screen}.html`).join('')}${c.reference ? `\nMatch the element: data-map-id="${c.reference}"` : ''}`,
      )
    return `Screen: screens/${screen}.html (version ${version})\n\n${requests.join('\n\n')}${behaviour(root, screen)}`
  })
  // Sending something new starts a version. Copying sent requests again does not.
  const fresh = chosen.filter((c) => c.status === 'open')
  if (fresh.length) {
    const requests = fresh.map((c) => ({ id: c.id, screen: c.screen, text: c.comment }))
    startRound(root, version, requests)
  }
  for (const c of fresh) c.status = 'sent'
  save(root, comments)
  return `${blocks.join('\n\n')}

Rules:
- Change only what is listed.
- A request may ask for a new screen or modal: create it with create_screen and connect it with add_interaction.
- A request may say what a click does: set it with add_interaction, never JavaScript.
- Keep data-map-id. Set data-map-rev="<request id>" on changed or new elements.
- Use the words in terminology.yaml.
- Use existing tokens and components. Ask before creating new ones.
- Do not add JavaScript.`
}

export const renameCommentScreen = (root: string, from: string, to: string) =>
  save(
    root,
    listComments(root).map((c) => (c.screen === from ? { ...c, screen: to } : c)),
  )

export function deleteScreenComments(root: string, screen: string) {
  const comments = listComments(root)
  const kept = comments.filter((c) => c.screen !== screen)
  if (kept.length !== comments.length) save(root, kept)
}
