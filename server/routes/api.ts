import path from 'node:path'
import express, { Router, type Request } from 'express'
import { onlyReads, runAction } from '../actions/index.ts'
import { requireTrusted, requireTrustedFile } from '../middleware/security.ts'
import { exportProject, restoreProject } from '../services/archive.ts'
import { projectRoot } from '../services/project.ts'
import { zipFolder } from '../services/delivery.ts'
import { changedScreens } from '../services/changes.ts'
import { config } from '../config.ts'
import { listPrompts, systemRecords, withFailures } from '../services/prompts.ts'
import { current, getState, isOpen, openProject, projectDirs, subscribe, viewing } from '../services/workspace.ts'

export const apiRouter = Router()

/** On the project the page names, or else on the one opened last. */
const scoped = <T>(name: unknown, run: () => T): T => (typeof name === 'string' && name ? viewing(name, run) : run())
const header = (req: Request) => decodeURIComponent(req.get('x-map-project') ?? '')

apiRouter.get('/state', (req, res) => void res.json(scoped(header(req), getState)))

/** The messages with all their calls, which the state leaves out for older ones. */
apiRouter.get('/history', (req, res) => {
  if (req.query.system !== undefined)
    return void res.json(systemRecords([config.systemDir, ...projectDirs()]).slice(-100))
  scoped(header(req), () => res.json(isOpen() ? withFailures(current(), listPrompts(current())).slice(-100) : []))
})

/** The screens the last message changed, or may have. */
apiRouter.get('/changes', (req, res) => {
  scoped(header(req), () => res.json(isOpen() ? changedScreens(current()) : { screens: [], unchanged: 0 }))
})

apiRouter.get('/events', (_req, res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
  res.write(': connected\n\n')
  const unsubscribe = subscribe(() => res.write('data: change\n\n'))
  res.on('close', unsubscribe)
})

apiRouter.get('/download', (req, res) => {
  scoped(req.query.project, () => {
    // Zipped first: a failure must not be answered as a file to save.
    const zip = Buffer.from(zipFolder(current()))
    res.attachment(`${path.basename(current())}.zip`)
    res.send(zip)
  })
})

apiRouter.get('/export', (req, res) => {
  scoped(req.query.project, () => {
    const archive = Buffer.from(exportProject(current(), { records: req.query.records !== '0' }))
    res.attachment(`${path.basename(current())}.designmap`)
    res.type('application/octet-stream').send(archive)
  })
})

const file = express.raw({ type: 'application/octet-stream', limit: '200mb' })
apiRouter.post('/import', requireTrustedFile, file, (req, res) => {
  const root = projectRoot(config.dataDir, String(req.query.name ?? ''))
  restoreProject(root, req.body)
  openProject(root)
  res.json({ result: null, state: getState() })
})

apiRouter.post('/:action', requireTrusted, (req, res) => {
  scoped(header(req), () => {
    const result = runAction(String(req.params.action), req.body, 'app')
    const name = String(req.params.action)
    res.json(onlyReads(name) ? { result } : { result, state: getState() })
  })
})
