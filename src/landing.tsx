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

const doc = hero.doc as unknown as TreeDoc
const isChild = new Set(Object.values(doc.unions).flatMap((u) => u.children))

/*
 * How the hero's family grows, in time units. Lines draw at one speed, so a long line takes longer
 * than a short one; cards, marriage lines and couple dots each take a fixed time. The whole timeline
 * is then fitted between START and END, as % of the hero's scroll.
 */
const START = 4
const END = 65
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
