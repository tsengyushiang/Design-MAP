import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './i18n/index.ts'
import './styles/theme.css'
import './styles/controls.css'
import './styles/app.css'

createRoot(document.getElementById('root')!).render(<App />)
