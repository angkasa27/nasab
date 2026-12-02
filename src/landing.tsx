import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { useTranslation } from 'react-i18next'
import i18next from 'i18next'
import './i18n'
import './styles.css'

/** The landing page (/ and /en/). A starting point: the logo, the slogan and a way into the editor. */
function Landing() {
  const { t } = useTranslation()
  // From the English landing, open the editor in English too.
  const app = i18next.language === 'en' && location.pathname.startsWith('/en/') ? '/app/?lang=en' : '/app/'
  return (
    <main className="landing">
      <img src="/logo.svg" alt="" width={72} height={72} />
      <h1>{t('app.title')}</h1>
      <p>{t('landing.slogan')}</p>
      <a className="ui-button primary" href={app}>
        {t('landing.open')}
      </a>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Landing />
  </StrictMode>,
)
