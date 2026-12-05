import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import i18next from 'i18next'
import { ChevronUp, Languages, Lock, Redo2, Search, Undo2 } from 'lucide-react'
import { LANGUAGES } from './i18n'
import { label, relationships } from './model/kinship'
import { FAMILY, q } from './landing-scene'

/*
 * "More in Nasab": a tile for each of the app's other features, each with a short looping picture. A
 * picture is a stage drawn at a fixed size and scaled to fit its tile; its loop plays from the start
 * whenever the tile comes on screen. With reduced motion the pictures stay still.
 */

type At = (el: Element, keyframes: Keyframe[], t: number, d: number, easing?: string) => Animation
type Find = (sel: string, whole?: boolean) => HTMLElement[]
const EASE = 'cubic-bezier(.2, .8, .2, 1)'
const grown = { opacity: 1, strokeDashoffset: 0 }
const drawn = (el: Element, at: At, t: number, d: number, easing = 'ease-out') => at(el, [{ opacity: 1, strokeDashoffset: 1 }, grown], t, d, easing)
const pop = (el: Element, at: At, t: number) => at(el, [{ opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1 }], t, 0.28)
const fade = (el: Element, at: At, t: number) => at(el, [{ opacity: 1 }, { opacity: 0 }], t, 0.2, 'ease-out')

// [seconds a loop takes, what happens in it]
const LOOPS: Record<string, [number, number, (at: At, $: (sel: string) => HTMLElement, $$: Find) => void]> = {
  // The language in the corner rolls over, then every label, one card after another; then back
  lang: [
    6.4,
    1.4,
    (at, _, $$) => {
      const flip = (there: boolean, t: number) =>
        $$('.roll', true).forEach((r, i) => {
          const [from, to] = there ? [q(r, '.a'), q(r, '.b')] : [q(r, '.b'), q(r, '.a')]
          at(from, [{ translate: '0 0', opacity: 1 }, { translate: '0 -100%', opacity: 0 }], t + i * 0.09, 0.35)
          at(to, [{ translate: '0 100%', opacity: 0 }, { translate: '0 0', opacity: 1 }], t + i * 0.09, 0.35)
        })
      flip(true, 1.6)
      flip(false, 4.8)
    },
  ],
  // A backup file leaves the laptop, arcs over to the phone, and the tree appears there
  local: [
    7,
    0.6,
    (at, $, $$) => {
      const file = $('.small-file')
      at(file, [{ opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1 }], 0.8, 0.35)
      at(file, [{ translate: '0 0', opacity: 1, scale: 1 }, { translate: '90px -60px', scale: 1.05, offset: 0.5 }, { translate: '186px -8px', opacity: 1, scale: 0.9 }], 1.5, 1.1, 'ease-in-out')
      at(file, [{ opacity: 1, scale: 0.9 }, { opacity: 0, scale: 0.4 }], 2.6, 0.25, 'ease-in')
      $$('.phone .scr > *').forEach((el, i) => at(el, [{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], 2.8 + i * 0.12, 0.3))
      $$('.phone .scr > *').forEach((el) => at(el, [{ opacity: 1 }, { opacity: 0 }], 6.2, 0.4))
    },
  ],
  // "Sum" is typed: S matches all three, Su two, Sum only Sumirah, who is ringed; then it clears
  search: [
    6.6,
    0.7,
    (at, $, $$) => {
      const cs = $$('.q .c')
      const [siti, sukarti, sumirah] = $$('.mini')
      at($('.ph'), [{ opacity: 1 }, { opacity: 0 }], 0.9, 0.01)
      cs.forEach((c, i) => at(c, [{ width: '0' }, { width: `${c.scrollWidth}px` }], 0.9 + i * 0.32, 0.01))
      at(siti, [{ opacity: 1 }, { opacity: 0.3 }], 1.25, 0.25)
      at(sukarti, [{ opacity: 1 }, { opacity: 0.3 }], 1.57, 0.25)
      at(sumirah, [{ outlineColor: 'transparent' }, { outlineColor: 'var(--build)' }], 1.65, 0.25)
      for (let i = 2; i >= 0; i--) at(cs[i], [{ width: `${cs[i].scrollWidth}px` }, { width: '0' }], 4.8 + (2 - i) * 0.08, 0.01)
      at($('.ph'), [{ opacity: 0 }, { opacity: 1 }], 5.05, 0.01)
      for (const el of [siti, sukarti]) at(el, [{ opacity: 0.3 }, { opacity: 1 }], 5.0, 0.3)
      at(sumirah, [{ outlineColor: 'var(--build)' }, { outlineColor: 'transparent' }], 5.0, 0.3)
    },
  ],
  // The couple's toggle is pressed: the children and their lines fade and it shows +2. Pressed again,
  // the lines draw down from it and the children pop in, as the hero's tree grows.
  fold: [
    7,
    1.2,
    (at, $, $$) => {
      const kids = $$('.kidc')
      const [trunk, ...branches] = $$('.lines .kid')
      const tog = $('.toggle')
      const press = (t: number) => at(tog, [{ scale: 1 }, { scale: 0.85 }, { scale: 1 }], t, 0.25, 'ease-in-out')
      const badge = (shut: boolean, t: number) => {
        at($('.chev'), [{ opacity: shut ? 1 : 0 }, { opacity: shut ? 0 : 1 }], t, 0.15)
        at($('.count'), [{ opacity: shut ? 0 : 1 }, { opacity: shut ? 1 : 0 }], t, 0.15)
        const [w, m] = [['22px', '-11px'], ['30px', '-15px']]
        at(tog, [{ width: shut ? w[0] : m[0], marginLeft: shut ? w[1] : m[1] }, { width: shut ? m[0] : w[0], marginLeft: shut ? m[1] : w[1] }], t, 0.2)
      }
      press(1.4)
      for (const el of [...kids, trunk, ...branches]) fade(el, at, 1.5)
      badge(true, 1.5)
      press(4.2)
      badge(false, 4.3)
      drawn(trunk, at, 4.3, 0.12, 'linear')
      for (const b of branches) drawn(b, at, 4.42, 0.18)
      for (const k of kids) pop(k, at, 4.56)
    },
  ],
  // An upright line goes from 5% of the canvas across to 95% and back, a rest at each end, its speed
  // one even bump (still, fastest at the middle, still). Left of it the cards are plain.
  cards: [
    4.4,
    0.6,
    (at, $) => {
      const st = $('.layer').parentElement!
      const pic = st.parentElement!
      // The stage is centred in the canvas and scaled by --k, so a point of the canvas is at this x
      const k = +getComputedStyle(st).getPropertyValue('--k') || 1
      const [lo, hi] = [0.05, 0.95].map((f) => `${230 + ((f - 0.5) * pic.clientWidth) / k}px`)
      const bump = 'cubic-bezier(.65, 0, .35, 1)'
      at(st, [{ '--cut': lo }, { '--cut': lo }], 0, 0.01)
      at(st, [{ '--cut': lo }, { '--cut': hi }], 0.8, 1.4, bump)
      at(st, [{ '--cut': hi }, { '--cut': lo }], 3.0, 1.4, bump)
    },
  ],
  // Undo twice: Alif goes, then Ratna. Redo twice: Ratna is back, then Alif, each line drawing before
  // its card pops in. Each button greys out when there's nothing left to undo or redo.
  undo: [
    9,
    1.0,
    (at, $, $$) => {
      const [u, r] = [$('.bar .u'), $('.bar .r')]
      const press = (el: Element, t: number) => at(el, [{ background: 'transparent' }, { background: 'var(--line)' }, { background: 'transparent' }], t, 0.3, 'ease-in-out')
      const able = (el: Element, on: boolean, t: number) => at(el, [{ opacity: on ? 0.35 : 1 }, { opacity: on ? 1 : 0.35 }], t, 0.2)
      const out = (cls: string, t: number) => $$(`.${cls}`).forEach((el) => fade(el, at, t))
      const grow = (cls: string, t: number) => {
        drawn($(`.lines .${cls}`), at, t, 0.15)
        $$(`.${cls}:not(path)`).forEach((el) => pop(el, at, t + 0.14))
      }
      press(u, 1.2)
      out('s1', 1.3)
      able(r, true, 1.3)
      press(u, 2.4)
      out('s0', 2.5)
      able(u, false, 2.5)
      press(r, 4.0)
      able(u, true, 4.1)
      grow('s0', 4.1)
      press(r, 5.2)
      able(r, false, 5.3)
      grow('s1', 5.3)
    },
  ],
}

/** A tile's picture: the stage at its size (w × h), scaled down to fit, and its loop if it has one. */
function Pic({ anim, w, h, corner, children }: { anim?: string; w?: number; h?: number; corner?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!w) return
    const pic = ref.current!
    const st = q(pic, '.st')
    const fit = new ResizeObserver(() => pic.style.setProperty('--k', String(Math.min(1, (pic.clientWidth - 24) / w))))
    fit.observe(pic)
    if (!anim || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => fit.disconnect()
    const [loop, skip, play] = LOOPS[anim]
    const at: At = (el, keyframes, t, d, easing = EASE) => el.animate(keyframes, { delay: t * 1000, duration: d * 1000, fill: 'forwards', easing })
    const $$: Find = (sel, whole) => [...(whole ? pic : st).querySelectorAll<HTMLElement>(sel)]
    const reset = () => pic.getAnimations({ subtree: true }).forEach((a) => a.cancel())
    // Each loop opens with a still moment; `skip` starts it just before the first move
    const run = () => (reset(), play(at, (sel) => q(st, sel), $$), pic.getAnimations({ subtree: true }).forEach((a) => (a.currentTime = skip * 1000)))
    let timer = 0
    const seen = new IntersectionObserver(([e]) => {
      clearInterval(timer)
      reset()
      if (!e.isIntersecting) return
      run()
      timer = window.setInterval(run, (loop - skip) * 1000)
    })
    seen.observe(pic)
    return () => {
      fit.disconnect()
      seen.disconnect()
      clearInterval(timer)
      reset()
    }
  }, [anim, w])
  return (
    <div className="pic" ref={ref} aria-hidden="true" style={w ? ({ '--w': w, '--h': h } as React.CSSProperties) : undefined}>
      {corner}
      {w ? (
        <div className="st">
          {children}
        </div>
      ) : (
        children
      )}
    </div>
  )
}

/** The app's card, white with a coloured avatar */
function Card({ id, x, y, className = '', children }: { id: string; x: number; y: number; className?: string; children: ReactNode }) {
  const { name, gender } = FAMILY.people[id]
  return (
    <div className={`mini ${gender} ${className}`} style={{ left: x, top: y }}>
      <span className="av">{name![0]}</span>
      <span>
        <b>{name}</b>
        <small>{children}</small>
      </span>
    </div>
  )
}

// The couple's lines: their marriage line, and down from its dot to each child's card
const FAMILY_LINES = ['M200 48H260', 'M230 48V103 Q230 113 220 113 L120 113 Q110 113 110 123 L110 150', 'M230 103 Q230 113 240 113 L340 113 Q350 113 350 123 L350 150']
const COUPLE_KIDS = [
  ['hadi', 20, 20],
  ['siti', 260, 20],
  ['rizky', 20, 150],
  ['dinda', 260, 150],
] as const
const SEARCHED: [string, number][] = [
  ['siti', 60],
  ['nenek1', 122],
  ['nenek2', 184],
]
const FORMATS = ['PNG', 'JPG', 'PDF', 'SVG']
const TINY_TREE = (
  <>
    <i style={{ left: '8%', top: '16%' }} />
    <i style={{ left: '66%', top: '16%' }} />
    <i style={{ left: '37%', top: '62%' }} />
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
      <path d="M34 23H66M50 23V62" />
    </svg>
  </>
)

export function More() {
  const { t, i18n } = useTranslation()
  const here = i18n.language as keyof typeof LANGUAGES
  const there = here === 'en' ? 'id' : 'en'
  const tThere = i18next.getFixedT(there)
  const rels = relationships(FAMILY, 'rizky')
  // A card's label as Rizky sees it, in a language
  const rel = (id: string, tt: typeof t = t) => (id === 'rizky' ? tt('viewpoint', { context: FAMILY.people[id].gender }) : label(tt, rels[id][0]))
  const roll = (a: string, b: string) => (
    <span className="roll">
      <i className="a">{a}</i>
      <i className="b">{b}</i>
    </span>
  )
  const tile = (key: string, pic: ReactNode, big = false) => (
    <article className={big ? 'tile big' : 'tile'}>
      {pic}
      <h3>{t(`landing.tiles.${key}.title`)}</h3>
      <p>{t(`landing.tiles.${key}.text`)}</p>
    </article>
  )

  return (
    <section className="more">
      <div className="wrap">
        <h2 className="reveal">{t('landing.more')}</h2>
        <p className="lead reveal">{t('landing.moreLead')}</p>
        <div className="bento">
          {tile(
            'lang',
            <Pic anim="lang" w={460} h={206} corner={<span className="corner"><Languages />{roll(LANGUAGES[here], LANGUAGES[there])}</span>}>
              <svg className="lines" width="460" height="230">
                {FAMILY_LINES.map((d) => <path key={d} d={d} />)}
              </svg>
              <i className="dot" style={{ left: 230, top: 48 }} />
              {COUPLE_KIDS.map(([id, x, y]) => (
                <Card key={id} id={id} x={x} y={y}>
                  {roll(rel(id), rel(id, tThere))}
                </Card>
              ))}
            </Pic>,
            true,
          )}
          {tile(
            'save',
            <Pic>
              <div className="pile">
                <div className="docs">
                  {FORMATS.map((f) => <span key={f} className="doc">{f}</span>)}
                </div>
                <div className="chips">
                  {[t('save.areaAll'), t('save.areaScreen'), t('landing.tiles.save.hires'), t('landing.tiles.save.transparent'), t('landing.tiles.save.cards')].map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </div>
              </div>
            </Pic>,
            true,
          )}
          {tile(
            'local',
            <Pic anim="local" w={360} h={220}>
              <div className="laptop">
                <div className="scr">{TINY_TREE}</div>
                <span className="lock">
                  <Lock />
                </span>
              </div>
              <div className="phone">
                <div className="scr">{TINY_TREE}</div>
              </div>
              <div className="file small-file">
                <i className="ext">{'JSON'}</i>
              </div>
            </Pic>,
          )}
          {tile(
            'search',
            <Pic anim="search" w={300} h={240}>
              <div className="search">
                <Search />
                <span className="q">
                  <i className="ph">{t('app.search')}</i>
                  {[...'Sum'].map((c, i) => <i key={i} className="c">{c}</i>)}
                  <i className="caret" />
                </span>
              </div>
              {SEARCHED.map(([id, y], i) => (
                <Card key={id} id={id} x={60} y={y} className={`m${i + 1}`}>
                  {rel(id)}
                </Card>
              ))}
            </Pic>,
          )}
          {tile(
            'cards',
            // The family in colour, and over it in plain up to the line
            <Pic anim="cards" w={460} h={206}>
              {['', 'plain'].map((look) => (
                <div key={look} className={`layer ${look}`}>
                  <svg className="lines" width="460" height="230">
                    {FAMILY_LINES.map((d) => <path key={d} d={d} />)}
                  </svg>
                  <i className="dot" style={{ left: 230, top: 48 }} />
                  {COUPLE_KIDS.map(([id, x, y]) => (
                    <Card key={id} id={id} x={x} y={y} className={look ? '' : 'tint'}>
                      {rel(id)}
                    </Card>
                  ))}
                </div>
              ))}
              <i className="wipe" />
            </Pic>,
          )}
          {tile(
            'fold',
            <Pic anim="fold" w={500} h={220}>
              <svg className="lines" width="500" height="220">
                <path d="M220 38H280" />
                <path className="kid" pathLength={1} d="M250 48V102" />
                <path className="kid" pathLength={1} d="M250 102 Q250 112 240 112 L130 112 Q120 112 120 122 L120 160" />
                <path className="kid" pathLength={1} d="M250 102 Q250 112 260 112 L370 112 Q380 112 380 122 L380 160" />
              </svg>
              <Card id="joko" x={40} y={10}>{rel('joko')}</Card>
              <Card id="endang" x={280} y={10}>{rel('endang')}</Card>
              <span className="toggle" style={{ left: 250, top: 38 }}>
                <i className="chev">
                  <ChevronUp strokeWidth={3.2} />
                </i>
                <i className="count">+2</i>
              </span>
              <Card id="rina" x={30} y={160} className="kidc">{rel('rina')}</Card>
              <Card id="bayu" x={290} y={160} className="kidc">{rel('bayu')}</Card>
            </Pic>,
          )}
          {tile(
            'undo',
            <Pic anim="undo" w={480} h={226}>
              <div className="bar">
                <span className="u">
                  <Undo2 /> {t('app.undo')}
                </span>
                <span className="r">
                  <Redo2 /> {t('app.redo')}
                </span>
              </div>
              <svg className="lines" width="480" height="226">
                <path className="s1" pathLength={1} d="M240 84V170" />
                <path className="s0" pathLength={1} d="M220 84H260" />
              </svg>
              <i className="dot s0" style={{ left: 240, top: 84 }} />
              <Card id="rizky" x={40} y={56}>{rel('rizky')}</Card>
              <Card id="ratna" x={260} y={56} className="s0">{rel('ratna')}</Card>
              <Card id="alif" x={150} y={170} className="s1">{rel('alif')}</Card>
            </Pic>,
          )}
        </div>
      </div>
    </section>
  )
}
