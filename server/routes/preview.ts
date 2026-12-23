import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import { config } from '../config.ts'
import { resolveInside } from '../lib/files.ts'
import { holdStates, previewHtml } from '../preview/render.ts'
import { componentsPage } from '../preview/sample.ts'
import { systemRules } from '../services/compliance.ts'
import { versionRoot } from '../services/history.ts'
import { current } from '../services/workspace.ts'

/**
 * Serves project files, of now or of a past version: /preview/~3/screens/home.html.
 * The design system is under /preview/~system/, with a screen of components that needs no project.
 */
export const previewRouter = Router()

previewRouter.get('/{*file}', (req, res) => {
  const relative = decodeURIComponent(req.path.slice(1))
  const match = /^~(\d+|system)\/(.*)$/.exec(relative)
  const system = match?.[1] === 'system'
  const dir = system ? config.systemDir : match ? versionRoot(current(), Number(match[1])) : current()
  const file = resolveInside(dir, match ? match[2] : relative)
  const components = system && match![2] === 'screens/components.html'
  const content = components
    ? Buffer.from(componentsPage([...systemRules(config.systemDir).components], String(req.query.lang)))
    : fs.readFileSync(file)
  const nonce = randomBytes(16).toString('base64')
  // Scripts of the project never run: only the one with this nonce does.
  res.set('content-security-policy', `sandbox allow-scripts; script-src 'nonce-${nonce}'; object-src 'none'`)
  // The sandboxed preview has no origin, and fonts need this to load.
  if (/\.(woff2?|ttf|otf)$/i.test(file)) res.set('access-control-allow-origin', '*')
  res.type(path.extname(file) || 'application/octet-stream')
  if (file.endsWith('.html')) res.send(previewHtml(content.toString('utf8'), nonce))
  else if (file.endsWith('.css')) res.send(holdStates(content.toString('utf8')))
  else res.send(content)
})
