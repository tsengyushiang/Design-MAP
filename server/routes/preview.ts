import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import { config } from '../config.ts'
import { resolveInside } from '../lib/files.ts'
import { demoAsOnScreens } from '../preview/demo.ts'
import { holdStates, previewHtml } from '../preview/render.ts'
import { terminologyPage, tokensPage } from '../preview/systemPages.ts'
import { isScreenPath } from '../services/spec.ts'
import { parseTerms, readTerminology } from '../services/terminology.ts'
import { readTokens } from '../services/tokens.ts'
import { current, viewing } from '../services/workspace.ts'

const NOT_MADE =
  '<!doctype html><html><head><meta charset="utf-8"></head><body><p>尚未製作 · Not made yet</p></body></html>'

// The project's scripts run, but without an origin and without a way to send anything. Nothing is
// loaded from outside the platform: a page holds what it needs, or this server does.
const POLICY = [
  'sandbox allow-scripts allow-forms allow-modals',
  "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:",
  "base-uri 'self'",
  "connect-src 'none'",
  "object-src 'none'",
  "form-action 'none'",
].join('; ')

/**
 * Serves the files of the open project: /preview/features/home/home.html.
 * The design system is under /preview/~system/, which needs no project.
 */
export const previewRouter = Router()

previewRouter.get('/{*file}', (req, res) => {
  // Looking up a name is sending something too.
  res.set('x-dns-prefetch-control', 'off')
  const asked = decodeURIComponent(req.path.slice(1))
  // /preview/~p/<project>/... is a page of that project; without it, of the one opened last.
  const own = /^~p\/([^/]+)\/(.*)$/.exec(asked)
  const relative = own ? own[2] : asked
  const match = /^~system\/(.*)$/.exec(relative)
  const dir = match ? config.systemDir : own ? viewing(own[1], current) : current()
  // The tokens and terminology of the design system, or a project's copy of them.
  const sheet = match ? match[1] : relative
  if (/^~(tokens|terminology)\.html$/.test(sheet)) {
    const html =
      sheet === '~tokens.html'
        ? tokensPage(readTokens(dir), req.query.lang)
        : terminologyPage(parseTerms(readTerminology(dir)), req.query.lang)
    res.set('content-security-policy', POLICY)
    return void res.type('html').send(previewHtml(html))
  }
  const file = resolveInside(dir, match ? match[1] : relative)
  // A link of the specification may lead to a screen still to be made.
  const planned = !match && isScreenPath(relative) && !fs.existsSync(file)
  const content = planned ? Buffer.from(NOT_MADE) : fs.readFileSync(file)
  res.set('content-security-policy', POLICY)
  // The sandboxed preview has no origin, and fonts need this to load.
  if (/\.(woff2?|ttf|otf)$/i.test(file)) res.set('access-control-allow-origin', '*')
  res.type(path.extname(file) || 'application/octet-stream')
  const demo = match ? null : /^((?:project-)?components\/([a-z0-9-]+))\/\2\.html$/.exec(relative)
  if (file.endsWith('.html'))
    res.send(
      previewHtml(demo ? demoAsOnScreens(content.toString('utf8'), dir, demo[1], demo[2]) : content.toString('utf8')),
    )
  else if (file.endsWith('.css')) res.send(holdStates(content.toString('utf8')))
  else res.send(content)
})
