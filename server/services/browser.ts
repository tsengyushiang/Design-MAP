import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { servePreview } from '../routes/preview.ts'

/** A phone, as the app shows it. */
export const PHONE = { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }
/** The time one command of the browser, or the loading of a page, may take. */
const LIMIT = 10_000
/** A name no network knows: everything the page asks for is answered from here. */
export const HOST = 'http://preview.invalid/preview/'
/** Tabs open at a time, over all requests: more wait, as the one browser has only so much memory. */
const TABS = 5

let open = 0
const queue: (() => void)[] = []

async function inTurn<T>(run: () => Promise<T>): Promise<T> {
  // One that waits is handed the place of the one that ends.
  if (open < TABS) open++
  else await new Promise<void>((next) => queue.push(next))
  try {
    return await run()
  } finally {
    const next = queue.shift()
    if (next) next()
    else open--
  }
}

type Params = Record<string, unknown>
interface Reply {
  id?: number
  method?: string
  sessionId?: string
  params: Params
  result: Params & { result?: { value?: unknown } }
  error?: { message: string }
}

/** A connection to the browser, by its own protocol (DevTools). */
export async function connect() {
  if (!config.browserUrl) throw new AppError('noBrowser', {}, 503)
  const version = await fetch(`${config.browserUrl}/json/version`, { signal: AbortSignal.timeout(LIMIT) })
  const { webSocketDebuggerUrl } = (await version.json()) as { webSocketDebuggerUrl: string }
  const socket = new WebSocket(webSocketDebuggerUrl)
  await new Promise((done, failed) => {
    socket.onopen = done
    socket.onerror = failed
  })
  let last = 0
  const waiting = new Map<number, (reply: Reply) => void>()
  const heard = new Set<(reply: Reply) => void>()
  socket.onmessage = (event) => {
    const reply = JSON.parse(String(event.data)) as Reply
    if (reply.id) waiting.get(reply.id)?.(reply)
    else heard.forEach((listen) => listen(reply))
  }
  const send = (method: string, params: Params = {}, sessionId?: string) =>
    new Promise<Reply['result']>((done, failed) => {
      const id = ++last
      const timer = setTimeout(() => failed(new Error(`${method} took too long`)), LIMIT)
      waiting.set(id, ({ result, error }) => {
        clearTimeout(timer)
        waiting.delete(id)
        if (error) failed(new Error(error.message))
        else done(result)
      })
      socket.send(JSON.stringify({ id, method, params, sessionId }))
    })

  /**
   * Loads one page of the preview in a tab of its own and tells what the expression gives there.
   * `then` is evaluated after it, with the page kept where it is: what it sends does not lead away.
   * Nothing is told of it when it could not be done.
   */
  const visit = (address: string, expression: string, then?: string) =>
    inTurn(async () => {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
      let listen: ((reply: Reply) => void) | undefined
      try {
        const { sessionId } = (await send('Target.attachToTarget', { targetId, flatten: true })) as {
          sessionId: string
        }
        const tell = (method: string, params?: Params) => send(method, params, sessionId)
        let loaded = () => {}
        const load = new Promise<void>((done) => (loaded = done))
        let held = false
        listen = (reply) => {
          if (reply.sessionId !== sessionId) return
          if (reply.method === 'Page.loadEventFired') loaded()
          // A dialog of the page would hold everything up.
          if (reply.method === 'Page.javascriptDialogOpening')
            void tell('Page.handleJavaScriptDialog', { accept: true })
          if (reply.method !== 'Fetch.requestPaused') return
          const { requestId, request, resourceType } = reply.params as {
            requestId: string
            resourceType: string
            request: { url: string }
          }
          // An aborted navigation leaves the document as it is.
          if (held && resourceType === 'Document')
            return void tell('Fetch.failRequest', { requestId, errorReason: 'Aborted' })
          try {
            if (!request.url.startsWith(HOST)) throw new Error('outside')
            const asked = decodeURIComponent(new URL(request.url).pathname.slice('/preview/'.length))
            const { headers, type, body } = servePreview(asked)
            const mime = type.includes('/') ? type : (MIME[type.replace('.', '')] ?? 'application/octet-stream')
            void tell('Fetch.fulfillRequest', {
              requestId,
              responseCode: 200,
              responseHeaders: Object.entries({ ...headers, 'content-type': mime }).map(([name, value]) => ({
                name,
                value,
              })),
              body: Buffer.from(body).toString('base64'),
            })
          } catch {
            void tell('Fetch.failRequest', { requestId, errorReason: 'Failed' })
          }
        }
        heard.add(listen)
        await tell('Page.enable')
        await tell('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
        await tell('Emulation.setDeviceMetricsOverride', PHONE)
        // As on a phone, where a scroll bar takes no room.
        await tell('Emulation.setScrollbarsHidden', { hidden: true })
        await tell('Page.navigate', { url: address })
        await Promise.race([load, new Promise((done) => setTimeout(done, LIMIT))])
        const evaluate = async (source: string) => {
          const asked = { expression: source, awaitPromise: true, returnByValue: true }
          return (await tell('Runtime.evaluate', asked)).result?.value
        }
        const first = await evaluate(expression)
        if (then === undefined) return first
        held = true
        return [first, await evaluate(then).catch(() => undefined)]
      } finally {
        if (listen) heard.delete(listen)
        await send('Target.closeTarget', { targetId }).catch(() => {})
      }
    })
  return { visit, close: () => socket.close() }
}

/** The address a page of a project has for the browser. */
export const pageAddress = (project: string, file: string, query = '') =>
  `${HOST}~p/${encodeURIComponent(project)}/${file.split('/').map(encodeURIComponent).join('/')}${query}`

const MIME: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
}
