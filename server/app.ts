import express from 'express'
import { config } from './config.ts'
import { handleErrors } from './middleware/errors.ts'
import { refusePreview, requireKnownHost } from './middleware/security.ts'
import { apiRouter } from './routes/api.ts'
import { mcpRouter } from './routes/mcp.ts'
import { previewRouter } from './routes/preview.ts'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  // Health checks come from the cluster, under another host name.
  app.get('/healthz', (_req, res) => void res.json({ ok: true }))
  app.use(requireKnownHost)
  // An import carries a whole project in one request.
  app.use(express.json({ limit: '40mb' }))
  app.use('/mcp', refusePreview, mcpRouter)
  app.use('/api', refusePreview, apiRouter)
  app.use('/preview', previewRouter)
  // The app frames only its own previews. This also holds where a frame goes by itself, as when a
  // script of a project sends its page elsewhere.
  app.use((_req, res, next) => {
    res.set('content-security-policy', "frame-src 'self' data: blob:")
    next()
  })
  app.use(express.static(config.distDir))
  app.use(handleErrors)
  return app
}
