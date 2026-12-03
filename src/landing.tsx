import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Trans, useTranslation } from 'react-i18next'
import i18next from 'i18next'
import { Languages, Mars, User, Venus } from 'lucide-react'
import { LANGUAGES, setLanguage } from './i18n'
import { label, relationships } from './model/kinship'
import type { Gender, TreeDoc } from './model/types'
import hero from './landing-tree.json'
import './landing.css'

// The landing page speaks its URL's language (/ Indonesian, /en/ English), whatever was saved before.
const lang = location.pathname.startsWith('/en/') ? 'en' : 'id'
const other = lang === 'en' ? 'id' : 'en'
i18next.changeLanguage(lang)
document.documentElement.lang = lang
const APP = lang === 'en' ? '/en/app/' : '/app/'
const HOME = { en: '/en/', id: '/' }

const HADITH_AR = 'تَعَلَّمُوا مِنْ أَنْسَابِكُمْ مَا تَصِلُونَ بِهِ أَرْحَامَكُمْ، فَإِنَّ صِلَةَ الرَّحِمِ مَحَبَّةٌ فِي الأَهْلِ، مَثْرَاةٌ فِي الْمَالِ، مَنْسَأَةٌ فِي الأَثَرِ'
const MODES = ['build', 'mahram', 'waris'] as const
const SHOTS = { build: '/landing/build.webp', mahram: '/landing/mahram.webp', waris: '/landing/waris.webp' }
const MORE = [
  { mode: 'build', items: ['b1', 'b2', 'b3'] },
  { mode: 'mahram', items: ['m1', 'm2', 'm3'] },
  { mode: 'waris', items: ['w1', 'w2', 'w3'] },
  { mode: 'other', items: ['o1', 'o2', 'o3'] },
] as const

const step = (s: number | null) => (s === null ? 'still' : `s${s}`)

/**
 * The hero's family, as the editor lays it out (positions and lines in landing-tree.json). It grows
 * one generation at a time as the page scrolls: blood relatives, their spouses, the marriage line and
 * dot, then the lines down. The labels come from the app's own kinship code, in the page's language.
 */
function Tree() {
  const { t } = useTranslation()
  const doc = hero.doc as unknown as TreeDoc
  const rels = relationships(doc)
  return (
    <div className="tree" aria-hidden="true" style={{ '--centre': `${hero.centre}px` } as React.CSSProperties}>
      <svg width="2400" height="900">
        {hero.edges.map((e, i) => (
          <path key={i} className={`${e.partner ? 'line-p' : 'line-c'} ${'spouse' in e ? 'spouse' : ''} ${step(e.step)}`} pathLength={e.step === null ? undefined : 1} d={e.d} />
        ))}
      </svg>
      {hero.dots.map((u, i) => (
        <i key={i} className={`u ${step(u.step)}`} style={{ left: u.x, top: u.y }} />
      ))}
      {hero.cards.map((c) => {
        const p = doc.people[c.id]
        const rel = c.id === doc.rootId ? t('viewpoint', { context: p.gender }) : label(t, rels[c.id][0])
        return (
          <div key={c.id} className={`pc ${p.gender} ${c.id === doc.rootId ? 'me' : ''} ${step(c.step)}`} style={{ left: c.x, top: c.y }}>
            <span className="av">{p.name![0]}</span>
            <span>
              <b>{p.name}</b>
              <small>{rel}</small>
            </span>
          </div>
        )
      })}
    </div>
  )
}

/** The editor's first step (Start in App.tsx), so the page ends where the app begins. It hands the
    name and gender to the editor, which makes the tree from them. */
function StartForm() {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [gender, setGender] = useState<Gender>('male')
  return (
    <form className="start" action={APP}>
      <h2>{t('start.lead')}</h2>
      <div className={`start-card ${gender}`}>
        <span className="avatar">{name.trim()[0]?.toUpperCase() ?? <User size={20} />}</span>
        <div className="start-fields">
          <input className="start-name" name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('start.yourName')} aria-label={t('start.yourName')} autoComplete="off" required />
          <input type="hidden" name="gender" value={gender} />
          <div className="start-gender" role="group" aria-label={t('start.gender')}>
            {(['male', 'female'] as const).map((g) => (
              <button type="button" key={g} aria-pressed={gender === g} onClick={() => setGender(g)}>
                {g === 'male' ? <Mars size={14} /> : <Venus size={14} />}
                {t(`start.${g}`)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <button className="btn dark">{t('start.create')} →</button>
    </form>
  )
}

function Landing() {
  const { t } = useTranslation()
  const switchTo = (icon?: boolean) => (
    <a className="lang" href={HOME[other]} onClick={() => setLanguage(other)}>
      {icon && <Languages size={16} />}
      {LANGUAGES[other]}
    </a>
  )
  const logo = (size: number) => (
    <a className="logo" href={HOME[lang]}>
      <img src="/logo.svg" alt="" width={size} height={size} />
      {t('app.title')}
    </a>
  )
  return (
    <>
      <main className="page">
        <header className="top wrap">
          {logo(32)}
          <nav>
            <a className="hide-sm" href="#features">
              {t('landing.features')}
            </a>
            {switchTo(true)}
            <a className="btn dark" href={APP}>
              {t('landing.open')}
            </a>
          </nav>
        </header>

        {/* The words scroll away as usual. Behind them the tree sticks, grows, zooms out and drifts up,
            until the quote fades in over it. Everything runs on this section's scroll (--grow). */}
        <section className="grow">
          <div className="intro">
            <h1>
              <Trans i18nKey="landing.title" components={[<br key="br" />, <em key="m" className="mahram" />, <em key="w" className="waris" />]} />
            </h1>
            <p>{t('landing.lead')}</p>
            <a className="btn dark" href={APP}>
              {t('start.lead')} →
            </a>
          </div>
          <div className="stage">
            <Tree />
          </div>
        </section>

        <section className="quote">
          <div className="wrap">
            <p className="ar" lang="ar" dir="rtl">
              {HADITH_AR}
            </p>
            <p className="tr">
              <span>{t('landing.hadith')}</span>
            </p>
            <cite>
              {t('landing.hadithSource')}
              <br />
              {t('landing.hadithGrade')}
            </cite>
          </div>
        </section>

        {/* Stacked cards: a header, then the app in a window that tips up as it comes in. The window
            shows a screenshot until there's a video. */}
        <section className="modes" id="features">
          <div className="wrap stack">
            {MODES.map((m, i) => (
              <article key={m} className={`panel ${m}`} style={{ '--i': i } as React.CSSProperties}>
                <div className="head">
                  <div className="tag">
                    <b>0{i + 1}</b> {t(`landing.${m}.tag`)}
                  </div>
                  <h2>{t(`landing.${m}.title`)}</h2>
                  <div>
                    <p>{t(`landing.${m}.text`)}</p>
                    <a className="btn white" href={APP}>
                      {t(`landing.${m}.cta`)}
                    </a>
                  </div>
                </div>
                <div className="shot">
                  <div className="window">
                    <div className="bar">
                      <i />
                      <i />
                      <i />
                      <span>nasab.asaa.dev{APP}</span>
                    </div>
                    <div className="video" style={{ backgroundImage: `url(${SHOTS[m]})` }} />
                    <div className="play">
                      <i>▶</i>
                      <div>
                        {t(`landing.${m}.video`)}
                        <small>{t(`landing.${m}.videoHint`)}</small>
                      </div>
                    </div>
                  </div>
                  {[1, 2].map((n) => (
                    <div key={n} className={`note n${n}`}>
                      <em>{t(`landing.${m}.note${n}Tag`)}</em>
                      {t(`landing.${m}.note${n}`)} <small>{t(`landing.${m}.note${n}Hint`)}</small>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="more">
          <div className="wrap">
            <h2 className="reveal">{t('landing.more')}</h2>
            <div className="grid reveal">
              {MORE.map((g) => (
                <div key={g.mode}>
                  <h3 className={g.mode}>{g.mode === 'other' ? t('landing.other') : t(`app.mode_${g.mode}`)}</h3>
                  {g.items.map((k) => (
                    <p key={k}>
                      <b>{t(`landing.items.${k}.title`)}</b>
                      {t(`landing.items.${k}.text`)}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Fixed behind the page, which lifts off it at the end */}
      <footer className="end">
        <StartForm />
        <div className="foot wrap">
          {logo(24)}
          <span>
            {LANGUAGES[lang]} · {switchTo()}
          </span>
        </div>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Landing />
  </StrictMode>,
)
