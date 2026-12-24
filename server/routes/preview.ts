import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import { config } from '../config.ts'
import { resolveInside } from '../lib/files.ts'
import { holdStates, previewHtml } from '../preview/render.ts'
import { atCurrentComponents, versionRoot } from '../services/history.ts'
import { current } from '../services/workspace.ts'

/**
 * Serves project files, of now or of a past version: /preview/~3/features/home/home.html.
 * The design system is under /preview/~system/, which needs no project.
 */
export const previewRouter = Router()

previewRouter.get('/{*file}', (req, res) => {
  const relative = decodeURIComponent(req.path.slice(1))
  const match = /^~(\d+|system)\/(.*)$/.exec(relative)
  const system = match?.[1] === 'system'
  const version = match && !system ? Number(match[1]) : 0
  const dir = system ? config.systemDir : version ? versionRoot(current(), version) : current()
  const file = resolveInside(dir, match ? match[2] : relative)
  const inside = path.relative(dir, file).replaceAll('\\', '/')

  // A version from before feature folders.
  const feature = /^features\/([^/]+)\/\1\.html$/.exec(inside)
  if (version && feature && !fs.existsSync(file) && fs.existsSync(path.join(dir, `screens/${feature[1]}.html`))) {
    res.redirect(`/preview/~${version}/screens/${encodeURIComponent(feature[1])}.html`)
    return
  }
  const content = version ? atCurrentComponents(config.systemDir, dir, inside) : fs.readFileSync(file)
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
