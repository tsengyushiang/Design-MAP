import type { RequestHandler } from 'express'
import { errorMessage } from '../../shared/errors.ts'
import { config } from '../config.ts'

/** Rejects other host names that resolve to this server (DNS rebinding). */
export const requireKnownHost: RequestHandler = (req, res, next) => {
  if (config.allowedHosts.includes(req.headers.host ?? '')) next()
  else res.status(403).json({ error: errorMessage('forbidden'), code: 'forbidden' })
}

/** Stops other web pages from changing data: same origin, and a body no form can send. */
const trusted =
  (type: string): RequestHandler =>
  (req, res, next) => {
    const { origin } = req.headers
    const sameOrigin = !origin || config.allowedHosts.includes(origin.replace(/^https?:\/\//, ''))
    if (sameOrigin && req.is(type)) next()
    else res.status(403).json({ error: errorMessage('forbidden'), code: 'forbidden' })
  }
export const requireTrusted = trusted('application/json')
export const requireTrustedFile = trusted('application/octet-stream')

/**
 * The preview runs the scripts of the project, sandboxed without an origin. They must not reach
 * the app: requests from there say so in Origin, or load the API as a page or a part of one.
 */
export const refusePreview: RequestHandler = (req, res, next) => {
  const loaded = ['iframe', 'script', 'image', 'style'].includes(String(req.headers['sec-fetch-dest']))
  if (req.headers.origin !== 'null' && !loaded) next()
  else res.status(403).json({ error: errorMessage('forbidden'), code: 'forbidden' })
}
