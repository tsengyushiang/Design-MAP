import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { en } from './locales/en.ts'
import { zhHant } from './locales/zh-Hant.ts'

export const LANGUAGES = { en: 'English', 'zh-Hant': '繁體中文' }
const STORAGE_KEY = 'design-map.language'

const stored = localStorage.getItem(STORAGE_KEY)
const preferred = stored ?? (navigator.language.startsWith('zh') ? 'zh-Hant' : 'en')

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, 'zh-Hant': { translation: zhHant } },
  lng: preferred,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

document.documentElement.lang = preferred
i18n.on('languageChanged', (language) => {
  localStorage.setItem(STORAGE_KEY, language)
  document.documentElement.lang = language
})
