import path from 'node:path'
import { Router } from 'express'
import { runAction } from '../actions/index.ts'
import { requireTrusted } from '../middleware/security.ts'
import { listVersions, versionRoot, zipFolder } from '../services/history.ts'
import { current, getState, subscribe } from '../services/workspace.ts'

export const apiRouter = Router()

apiRouter.get('/state', (_req, res) => void res.json(getState()))

apiRouter.get('/events', (_req, res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
  res.write(': connected\n\n')
  const unsubscribe = subscribe(() => res.write('data: change\n\n'))
  res.on('close', unsubscribe)
})

apiRouter.get('/download', (req, res) => {
  const version = Number(req.query.version ?? 0)
  const dir = version ? versionRoot(current(), version) : current()
  res.attachment(`${path.basename(current())}-v${version || (listVersions(current()).at(-1)?.number ?? 1)}.zip`)
  res.send(Buffer.from(zipFolder(dir, req.query.clean !== undefined)))
})

apiRouter.post('/:action', requireTrusted, (req, res) => {
  const result = runAction(String(req.params.action), req.body, 'app')
  res.json({ result, state: getState() })
})
