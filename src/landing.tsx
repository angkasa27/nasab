import { StrictMode, createElement, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Trans, useTranslation } from 'react-i18next'
import i18next from 'i18next'
import { HeartHandshake, Languages, Mars, Network, Scale, User, Venus } from 'lucide-react'
import { LANGUAGES, setLanguage } from './i18n'
import { label, relationships } from './model/kinship'
import type { Gender, TreeDoc } from './model/types'
import hero from './landing-tree.json'
import { SusunScene } from './landing-susun'
import { MahramScene } from './landing-mahram'
import { WarisScene } from './landing-waris'
import { More } from './landing-more'
import './landing.css'

// The landing page speaks its URL's language (/ Indonesian, /en/ English), whatever was saved before.
const lang = location.pathname.startsWith('/en/') ? 'en' : 'id'
const other = lang === 'en' ? 'id' : 'en'
i18next.changeLanguage(lang)
document.documentElement.lang = lang
const APP = lang === 'en' ? '/en/app/' : '/app/'
const REPO = 'https://github.com/angkasa27/nasab'

// Lucide has no brand icons; this is GitHub's mark
const GitHub = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.11.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.69 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.68.8.56A11.5 11.5 0 0 0 12 .5Z" />
  </svg>
)
const HOME = { en: '/en/', id: '/' }

const HADITH_AR = 'تَعَلَّمُوا مِنْ أَنْسَابِكُمْ مَا تَصِلُونَ بِهِ أَرْحَامَكُمْ، فَإِنَّ صِلَةَ الرَّحِمِ مَحَبَّةٌ فِي الأَهْلِ، مَثْرَاةٌ فِي الْمَالِ، مَنْسَأَةٌ فِي الأَثَرِ'
const MODES = ['build', 'mahram', 'waris'] as const
// The app's mode switch icons
const ICONS = { build: Network, mahram: HeartHandshake, waris: Scale }
const SCENES = { build: SusunScene, mahram: MahramScene, waris: WarisScene } as const

const doc = hero.doc as unknown as TreeDoc
const isChild = new Set(Object.values(doc.unions).flatMap((u) => u.children))

/*
 * How the hero's family grows, in time units. Lines draw at one speed, so a long line takes longer
 * than a short one; cards, marriage lines and couple dots each take a fixed time. The whole timeline
 * is then fitted between START and END, as % of the hero's scroll.
 */
const START = 4
const END = 62
const LINE_SPEED = 100 // px of line per unit
const CARD = 2.5
const MARRIAGE = 2
const DOT = 1.5

/** A path's length: the straight distances between its points (corner curves count as their two sides). */
const length = (d: string) => {
  const pts = [...d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [+m[1], +m[2]])
  return pts.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - pts[i][0], y - pts[i][1]), 0)
}

/**
 * When each card, dot and line (`from>to`) grows in, as a scroll range. One generation at a time: the
 * lines down leave their couple dots together and each child pops in when its own line reaches it;
 * after the last child, the spouses pop in, the marriage lines draw from the blood relative across
 * to the spouse, and the couple dots pop on them. The couple at the top is there from the start.
 */
function timeline(): Record<string, string> {
  const at: Record<string, [number, number]> = {}
  const unions = Object.entries(doc.unions)
  const path = Object.fromEntries(hero.edges.map((e) => [`${e.from}>${e.to}`, e.d]))
  let t = 0
  let gen = unions.filter(([, u]) => !u.partners.some((p) => isChild.has(p)))
  while (gen.length) {
    const start = t
    const kids = gen.flatMap(([id, u]) =>
      u.children.map((c) => {
        const drawn = start + length(path[`${id}>${c}`]) / LINE_SPEED
        at[`${id}>${c}`] = [start, drawn]
        at[c] = [drawn, drawn + CARD]
        t = Math.max(t, drawn + CARD)
        return c
      }),
    )
    gen = unions.filter(([, u]) => u.partners.some((p) => kids.includes(p)))
    if (!gen.length) break
    for (const [id, u] of gen) {
      const blood = u.partners.find((p) => kids.includes(p))!
      const spouse = u.partners.find((p) => p !== blood)!
      at[spouse] = [t, t + CARD]
      at[`${blood}>${id}`] = [t + CARD, t + CARD + MARRIAGE / 2]
      at[`${spouse}>${id}`] = [t + CARD + MARRIAGE / 2, t + CARD + MARRIAGE]
      at[id] = [t + CARD + MARRIAGE, t + CARD + MARRIAGE + DOT]
    }
    t += CARD + MARRIAGE + DOT
  }
  const pct = (x: number) => `contain ${(START + ((END - START) * x) / t).toFixed(2)}%`
  return Object.fromEntries(Object.entries(at).map(([k, [a, b]]) => [k, `${pct(a)} ${pct(b)}`]))
}
const GROW = timeline()
/** A piece's scroll range, or nothing for the ones shown from the start. */
const grow = (key: string) => (GROW[key] ? { animationRange: GROW[key] } : undefined)

/**
 * The hero's family, as the editor lays it out (positions and lines in landing-tree.json), growing as
 * the page scrolls (timeline above). The labels come from the app's own kinship code, in the page's
 * language.
 */
function Tree() {
  const { t } = useTranslation()
  const rels = relationships(doc)
  return (
    <div className="tree" aria-hidden="true" style={{ '--centre': `${hero.centre}px` } as React.CSSProperties}>
      <svg width="2400" height="900">
        {hero.edges.map((e) => {
          const key = `${e.from}>${e.to}`
          const marriage = e.to in doc.unions
          // The spouse's half of a marriage line draws backwards, on from the blood relative's half.
          const cls = [marriage ? 'line-p' : 'line-c', marriage && !isChild.has(e.from) && 'spouse', !GROW[key] && 'still']
          return <path key={key} className={cls.filter(Boolean).join(' ')} pathLength={GROW[key] ? 1 : undefined} style={grow(key)} d={e.d} />
        })}
      </svg>
      {hero.dots.map((u) => (
        <i key={u.id} className={`u ${GROW[u.id] ? '' : 'still'}`} style={{ left: u.x, top: u.y, ...grow(u.id) }} />
      ))}
      {hero.cards.map((c) => {
        const p = doc.people[c.id]
        const rel = c.id === doc.rootId ? t('viewpoint', { context: p.gender }) : label(t, rels[c.id][0])
        return (
          <div key={c.id} className={`pc ${p.gender} ${c.id === doc.rootId ? 'me' : ''} ${GROW[c.id] ? '' : 'still'}`} style={{ left: c.x, top: c.y, ...grow(c.id) }}>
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
  // The tree keeps zooming and drifting under the quote for almost two screens after the quote has covered
  // it. Once the quote's solid part (.covers, 42vh down it) is past the top, the tree isn't drawn at all.
  const stage = useRef<HTMLDivElement>(null)
  const covers = useRef<HTMLElement>(null)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => stage.current!.classList.toggle('covered', !e.isIntersecting && e.boundingClientRect.top < 0))
    io.observe(covers.current!)
    return () => io.disconnect()
  }, [])
  const switchTo = (icon?: boolean) => (
    <a className="lang" href={HOME[other]} onClick={() => setLanguage(other)}>
      {icon && <Languages size={16} />}
      {icon ? (
        <>
          <span className="hide-sm">{LANGUAGES[other]}</span>
          <span className="show-sm">{other.toUpperCase()}</span>
        </>
      ) : (
        LANGUAGES[other]
      )}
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
            <a className="btn dark" href={REPO} target="_blank" rel="noreferrer">
              <GitHub />
              {t('landing.github')}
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
          <div className="stage" ref={stage}>
            <Tree />
          </div>
        </section>

        <section className="quote">
          <i className="covers" ref={covers} aria-hidden />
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

        {/* Stacked cards: a header, then the app in a window. Each plays its scene. */}
        <section className="modes" id="features">
          <div className="wrap stack">
            {MODES.map((m, i) => (
              <article key={m} className={`panel ${m}`} style={{ '--i': i } as React.CSSProperties}>
                <div className="head">
                  <div className="tag">
                    <b>{createElement(ICONS[m], { size: 15 })}</b>
                    <span>{t(`app.mode_${m}`)}</span>
                  </div>
                  <h2>{t(`landing.${m}.title`)}</h2>
                  <p>{t(`landing.${m}.text`)}</p>
                </div>
                <div className="shot">{createElement(SCENES[m])}</div>
              </article>
            ))}
          </div>
        </section>

        <More />
      </main>

      {/* The last card, with the start form, then the bar */}
      <footer className="end">
        <StartForm />
        <div className="foot">
          {logo(24)}
          <span>
            {LANGUAGES[lang]} · {switchTo()}
          </span>
          <a className="gh" href={REPO} target="_blank" rel="noreferrer">
            <GitHub />
            {t('landing.github')}
          </a>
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
