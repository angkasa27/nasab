import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import id from './locales/id.json'

/** Languages offered in the switcher, by their own name (not translated). */
export const LANGUAGES = { en: 'English', id: 'Bahasa Indonesia' } as const
export type Language = keyof typeof LANGUAGES
const KEY = 'family-tree:lang'

/** Saved choice, else ?lang= (the English landing links to /app/?lang=en), else English on /en/, else the
    browser's language (Indonesian for id-*), else English. */
function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved && saved in LANGUAGES) return saved as Language
  } catch {
    /* storage unavailable */
  }
  const asked = new URLSearchParams(location.search).get('lang')
  if (asked && asked in LANGUAGES) return asked as Language
  if (location.pathname.startsWith('/en/')) return 'en'
  return navigator.language?.toLowerCase().startsWith('id') ? 'id' : 'en'
}

export function setLanguage(lang: Language) {
  i18next.changeLanguage(lang)
  document.documentElement.lang = lang
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    /* keep it for this visit only */
  }
}

const lng = initialLanguage()
document.documentElement.lang = lng
i18next.use(initReactI18next).init({
  lng,
  fallbackLng: 'en',
  resources: { en: { translation: en }, id: { translation: id } },
  interpolation: { escapeValue: false },
})
