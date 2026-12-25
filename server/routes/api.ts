import path from 'node:path'
import { Router, type Request } from 'express'
import { runAction } from '../actions/index.ts'
import { requireTrusted } from '../middleware/security.ts'
import { zipFolder } from '../services/snapshot.ts'
import { current, getState, subscribe, viewing } from '../services/workspace.ts'

export const apiRouter = Router()

/** On the project the page names, or else on the one opened last. */
const scoped = <T>(name: unknown, run: () => T): T => (typeof name === 'string' && name ? viewing(name, run) : run())
const header = (req: Request) => decodeURIComponent(req.get('x-map-project') ?? '')

apiRouter.get('/state', (req, res) => void res.json(scoped(header(req), getState)))

apiRouter.get('/events', (_req, res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
  res.write(': connected\n\n')
  const unsubscribe = subscribe(() => res.write('data: change\n\n'))
  res.on('close', unsubscribe)
})

apiRouter.get('/download', (req, res) => {
  scoped(req.query.project, () => {
    res.attachment(`${path.basename(current())}.zip`)
    res.send(Buffer.from(zipFolder(current(), { clean: req.query.clean !== undefined })))
  })
})

apiRouter.post('/:action', requireTrusted, (req, res) => {
  scoped(header(req), () => {
    const result = runAction(String(req.params.action), req.body, 'app')
    res.json({ result, state: getState() })
  })
})
