import { createApp } from './app.ts'
import { config } from './config.ts'
import { prepareSystem } from './services/workspace.ts'

prepareSystem()
createApp().listen(config.port, config.host, () => console.log(`Design MAP: http://${config.allowedHosts[0]}`))
