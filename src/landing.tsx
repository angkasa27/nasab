import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { useTranslation } from 'react-i18next'
import './i18n'
import './styles.css'

/** The landing page (/ and /en/). A starting point: the logo, the slogan and a way into the editor. */
function Landing() {
  const { t } = useTranslation()
  // Each landing opens the editor in its own language: /en/ → /en/app/.
  const app = location.pathname.startsWith('/en/') ? '/en/app/' : '/app/'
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
