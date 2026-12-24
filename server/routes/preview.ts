import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import { config } from '../config.ts'
import { resolveInside } from '../lib/files.ts'
import { holdStates, previewHtml } from '../preview/render.ts'
import { current } from '../services/workspace.ts'

/**
 * Serves the files of the open project: /preview/features/home/home.html.
 * The design system is under /preview/~system/, which needs no project.
 */
export const previewRouter = Router()

previewRouter.get('/{*file}', (req, res) => {
  const relative = decodeURIComponent(req.path.slice(1))
  const match = /^~system\/(.*)$/.exec(relative)
  const dir = match ? config.systemDir : current()
  const file = resolveInside(dir, match ? match[1] : relative)
  const content = fs.readFileSync(file)
  // The project's scripts run, but without an origin and without a way to send anything.
  res.set(
    'content-security-policy',
    "sandbox allow-scripts allow-forms allow-modals; connect-src 'none'; object-src 'none'; form-action 'none'",
  )
  // The sandboxed preview has no origin, and fonts need this to load.
  if (/\.(woff2?|ttf|otf)$/i.test(file)) res.set('access-control-allow-origin', '*')
  res.type(path.extname(file) || 'application/octet-stream')
  if (file.endsWith('.html')) res.send(previewHtml(content.toString('utf8')))
  else if (file.endsWith('.css')) res.send(holdStates(content.toString('utf8')))
  else res.send(content)
})
