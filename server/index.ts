import { createApp } from './app.ts'
import { config } from './config.ts'
import { openLast, prepareSystem } from './services/workspace.ts'

prepareSystem()
openLast()
createApp().listen(config.port, config.host, () => console.log(`Design MAP: http://${config.allowedHosts[0]}`))
