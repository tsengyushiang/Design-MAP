import type { RequestHandler } from 'express'
import { errorMessage } from '../../shared/errors.ts'
import { config } from '../config.ts'

/** Rejects other host names that resolve to this server (DNS rebinding). */
export const requireKnownHost: RequestHandler = (req, res, next) => {
  if (config.allowedHosts.includes(req.headers.host ?? '')) next()
  else res.status(403).json({ error: errorMessage('forbidden'), code: 'forbidden' })
}

/** Stops other web pages from changing data: same origin and a JSON body only. */
export const requireTrusted: RequestHandler = (req, res, next) => {
  const { origin } = req.headers
  const sameOrigin = !origin || config.allowedHosts.includes(origin.replace(/^https?:\/\//, ''))
  if (sameOrigin && req.is('application/json')) next()
  else res.status(403).json({ error: errorMessage('forbidden'), code: 'forbidden' })
}
