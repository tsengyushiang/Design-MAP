import os from 'node:os'
import path from 'node:path'

const port = Number(process.env.PORT ?? 4310)
const dataDir = process.env.DATA_DIR ?? null

/** Every environment setting is read here and nowhere else. */
export const config = {
  port,
  host: process.env.HOST ?? '127.0.0.1',
  allowedHosts: process.env.ALLOWED_HOSTS?.split(',') ?? [`127.0.0.1:${port}`, `localhost:${port}`],
  /** When set (in a container), projects are named folders inside it. */
  dataDir,
  /** The design system shared by all projects. Hidden, so it is never taken for a project. */
  systemDir: dataDir ? path.join(dataDir, '.system') : path.join(os.homedir(), '.design-map', 'system'),
  /** The project whose design wins when the system is first put together. */
  seedProject: process.env.SEED_PROJECT ?? '',
  /** A headless browser to measure layouts with (its DevTools address). Without one that is not done. */
  browserUrl: process.env.BROWSER_URL ?? '',
  distDir: path.resolve(import.meta.dirname, '../dist'),
}
