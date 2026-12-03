import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Heart, Plus, Users } from 'lucide-react'
import { label, relationships } from './model/kinship'
import type { Gender, Person, TreeDoc } from './model/types'

/*
 * The Susun card's scene: someone builds a family in the editor. Rizky is selected, adds his parents,
 * his wife, his sister and two children, then the wider family grows in, and it all fades back to him.
 * The family is a real tree, so the labels come from the app's kinship code in the page's language.
 */

// [id, name, gender, x, y, deceased]. People without a place are only there to make the tree whole
// (a cousin's spouse, say) and aren't drawn.
const PEOPLE: [string, string, Gender, number?, number?, boolean?][] = [
  ['rizky', 'Rizky Pratama', 'male', 190, 300],
  ['hadi', 'Hadi Susanto', 'male', 80, 140],
  ['siti', 'Siti Aminah', 'female', 300, 140],
  ['ratna', 'Ratna Sari', 'female', 430, 300],
  ['dinda', 'Dinda Ayu', 'female', -50, 300],
  ['alif', 'Ahmad Alif', 'male', 200, 440],
  ['aisyah', 'Aisyah Zahra', 'female', 420, 440],
  // The wider family. Uneven on purpose: Hadi's side is bigger (a brother with a wife and two children,
  // a great-grandfather), Siti's smaller (a sister, her husband, one child).
  ['buyut', 'Kartodiharjo', 'male', -150, -180, true],
  ['kakek1', 'Soedarmo', 'male', -150, -20, true],
  ['nenek1', 'Sukarti', 'female', 70, -20],
  ['kakek2', 'Kartono', 'male', 310, -20],
  ['nenek2', 'Sumirah', 'female', 530, -20],
  ['endang', 'Endang Sari', 'female', -400, 140],
  ['joko', 'Joko Purnomo', 'male', -160, 140],
  ['wati', 'Wati Lestari', 'female', 540, 140],
  ['budi', 'Budi Santoso', 'male', 780, 140],
  ['bayu', 'Bayu Purnomo', 'male', -760, 300],
  ['rina', 'Rina Purnomo', 'female', -520, 300],
  ['arif', 'Arif Wibowo', 'male', -50, 300],
  ['nadia', 'Nadia Santoso', 'female', 660, 300],
  ['dimas', 'Dimas Purnomo', 'male', -760, 440],
  ['fajar', 'Fajar Hidayat', 'male', -520, 440],
  ['kirana', 'Kirana Putri', 'female', -170, 440],
  ['raka', 'Raka Santoso', 'male', 660, 440],
  ['buyutPutri', '', 'female'],
  ['rinaSuami', '', 'male'],
  ['bayuIstri', '', 'female'],
  ['nadiaSuami', '', 'male'],
]
// [husband, wife, children, eldest first]
const UNIONS: [string, string, string[]][] = [
  ['buyut', 'buyutPutri', ['kakek1']],
  ['kakek1', 'nenek1', ['joko', 'hadi']],
  ['kakek2', 'nenek2', ['siti', 'wati']],
  ['hadi', 'siti', ['rizky', 'dinda']],
  ['rizky', 'ratna', ['alif', 'aisyah']],
  ['joko', 'endang', ['rina', 'bayu']],
  ['budi', 'wati', ['nadia']],
  ['arif', 'dinda', ['kirana']],
  ['rinaSuami', 'rina', ['fajar']],
  ['bayu', 'bayuIstri', ['dimas']],
  ['nadiaSuami', 'nadia', ['raka']],
]
const order = Object.fromEntries(UNIONS.flatMap(([, , kids]) => kids.map((k, i) => [k, i])))
const DOC: TreeDoc = {
  rootId: 'rizky',
  people: Object.fromEntries(
    PEOPLE.map(([id, name, gender, , , deceased = false]): [string, Person] => [
      id,
      { id, name, gender, birth: null, death: null, deceased, birthOrder: order[id] ?? 0, multipleBirthGroup: null, muslim: true },
    ]),
  ),
  unions: Object.fromEntries(
    UNIONS.map(([m, f, children], i) => [
      `u${i}`,
      { id: `u${i}`, partners: [m, f], status: 'married', consummated: true, order: { [m]: 1, [f]: 1 }, children },
    ]),
  ),
}

// The lines, with corners rounded like the app's (10px). A branch that leaves a line already drawn starts
// a little way back along it, so it curves away from it.
const LINES: Record<string, string> = {
  up: 'M280 300V168',
  hadi: 'M280 168H260',
  siti: 'M280 168H300',
  ratna: 'M370 328H430',
  dinda: 'M280 230 Q280 240 270 240 L50 240',
  'dinda-drop': 'M50 240Q40 240 40 250L40 300',
  // when Arif joins, the line to Dinda stretches left as she slides over to make room
  'dinda-far': 'M50 240L-190 240',
  down: 'M400 328V400',
  alif: 'M400 400 Q400 410 390 410 L300 410 Q290 410 290 420 L290 440',
  aisyah: 'M400 400 Q400 410 410 410 L500 410 Q510 410 510 420 L510 440',
  g1: 'M170 140 L170 100 Q170 90 160 90 L60 90 Q50 90 50 80 L50 8',
  g1a: 'M50 8H30',
  g1b: 'M50 8H70',
  buyut: 'M-60 -20V-124',
  joko: 'M50 80 Q50 90 40 90 L-60 90 Q-70 90 -70 100 L-70 140',
  endang: 'M-160 168H-220',
  rina: 'M-190 168 L-190 190 Q-190 200 -200 200 L-420 200 Q-430 200 -430 210 L-430 300',
  bayu: 'M-430 200 L-660 200 Q-670 200 -670 210 L-670 300',
  g2: 'M390 140 L390 100 Q390 90 400 90 L500 90 Q510 90 510 80 L510 8',
  g2a: 'M510 8H490',
  g2b: 'M510 8H530',
  wati: 'M510 80 Q510 90 520 90 L620 90 Q630 90 630 100 L630 140',
  budi: 'M720 168H780',
  nadia: 'M750 168V300',
  dimas: 'M-670 356V440',
  fajar: 'M-430 356V440',
  arif: 'M-110 328H-50',
  kirana: 'M-80 328V440',
  raka: 'M750 356V440',
}

/*
 * The camera puts a point of the family (x, y) in the middle of the 560 frame at a zoom (s). After each
 * add it ends on Rizky and whoever was just added, with his side buttons inside the frame too.
 */
type View = [number, number, number]
const VIEW: Record<string, View> = {
  start: [1.5, 280, 328], // Rizky alone
  parents: [1.1, 280, 248], // with his parents; the next two only slide sideways from here
  spouse: [1.1, 374, 248],
  sibling: [1.1, 160, 248],
  children: [1.05, 400, 398],
  all: [0.76, 280, 318], // everyone so far
  grown: [0.72, 280, 215], // the wider family, centred on Rizky's; the sides hang off
}
const LOOP = 18.7 // seconds
const EASE = 'cubic-bezier(.2, .8, .2, 1)'
const camera = ([s, x, y]: View) => `translate(${280 - s * x}px, ${280 - s * y}px) scale(${s})`
/** An element of the scene (no generics: the i18n test would read <…> as text) */
const q = (scene: Element, sel: string) => scene.querySelector(sel) as HTMLElement

function play(scene: HTMLElement) {
  const $ = (sel: string) => q(scene, sel)
  const p = (id: string) => $(`[data-p=${id}]`)
  // Made in time order, so a later animation wins over an earlier one on the same element.
  const at = (el: Element, keyframes: Keyframe[], t: number, d: number, easing = EASE) =>
    el.animate(keyframes, { delay: t * 1000, duration: d * 1000, fill: 'forwards', easing })
  const show = (id: string, t: number) => at(p(id), [{ opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1 }], t, 0.3)
  const draw = (l: string, t: number, d: number) => at($(`[data-l=${l}]`), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], t, d, 'ease-in-out')
  // One move per add, from wherever the camera is. The path is worked out here rather than left to the
  // browser, which blends the transform in a straight line: the zoom then runs fast and crawls, and the
  // point it heads for swims sideways. Here the zoom changes at a steady rate and the middle slides straight.
  let from = VIEW.start
  const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2)
  const move = (view: View, t: number, d: number) => {
    const [s0, x0, y0] = from
    const [s1, x1, y1] = view
    from = view
    const frames = Array.from({ length: 49 }, (_, i) => {
      const k = ease(i / 48)
      return { transform: camera([s0 * (s1 / s0) ** k, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k]) }
    })
    at($('.cam'), frames, t, d, 'linear')
  }
  // The ring sits behind the card and only fades, settling in from a touch outside
  const ring = (t: number, on: boolean) =>
    at($('.ring'), on ? [{ opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1 }] : [{ opacity: 1 }, { opacity: 0 }], t, on ? 0.25 : 0.15, 'ease-out')
  const select = (t: number, names: string[]) => {
    ring(t, true)
    names.forEach((n) => at($(`.b-${n}`), [{ opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1 }], t, 0.3))
  }
  const deselect = (t: number, names: string[]) => {
    ring(t, false)
    names.forEach((n) => at($(`.b-${n}`), [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.4 }], t, 0.2, 'ease-in'))
  }
  // A tap: a ring on the button, and the button presses in
  const tap = (name: string, t: number) => {
    const b = $(`.b-${name}`)
    const [x, y] = b.dataset.tap!.split(' ').map((v) => v + 'px')
    at($('.tap'), [{ left: x, top: y, opacity: 0.5, scale: 0.3 }, { left: x, top: y, opacity: 0, scale: 1.4 }], t, 0.6, 'ease-out')
    at(b, [{ scale: 1 }, { scale: 0.88 }, { scale: 1 }], t, 0.3, 'ease-in-out')
  }

  // 1. Rizky alone, then selected
  select(0.6, ['parent', 'sibling', 'spouse', 'child'])
  // 2. + parents: the line goes up as Rizky moves down
  tap('parent', 1.5)
  deselect(1.75, ['parent', 'sibling', 'spouse', 'child'])
  move(VIEW.parents, 1.9, 0.85)
  draw('up', 1.9, 0.5)
  draw('hadi', 2.4, 0.15)
  draw('siti', 2.4, 0.15)
  show('hadi', 2.6)
  show('siti', 2.6)
  select(3.1, ['sibling', 'spouse', 'child'])
  // 3. + spouse: the line goes right as the view slides left
  tap('spouse', 3.8)
  deselect(4.05, ['sibling', 'spouse', 'child'])
  move(VIEW.spouse, 4.2, 0.8)
  draw('ratna', 4.2, 0.4)
  show('ratna', 4.65)
  select(5.1, ['sibling', 'child'])
  // 4. + sibling: off the line to the parents, across and down to Dinda
  tap('sibling', 5.8)
  deselect(6.05, ['sibling', 'child'])
  move(VIEW.sibling, 6.2, 0.85)
  draw('dinda', 6.2, 0.45)
  draw('dinda-drop', 6.65, 0.15)
  show('dinda', 6.85)
  select(7.3, ['child'])
  // 5. + child: down from Rizky and Ratna's line to both children
  tap('child', 8.0)
  deselect(8.25, ['child'])
  move(VIEW.children, 8.4, 0.85)
  draw('down', 8.4, 0.35)
  draw('alif', 8.75, 0.3)
  draw('aisyah', 8.75, 0.3)
  show('alif', 9.1)
  show('aisyah', 9.1)
  // 6. Everyone in view
  move(VIEW.all, 10.3, 0.9)
  // 7. The wider family grows in: Hadi's side first, Siti's a beat later, each person when their own line
  //    reaches them, so it ripples out unevenly. The view eases out the whole time.
  move(VIEW.grown, 11.6, 3.0)
  draw('g1', 11.7, 0.45)
  draw('g1a', 12.15, 0.15)
  draw('g1b', 12.15, 0.15)
  show('kakek1', 12.3)
  show('nenek1', 12.3)
  draw('buyut', 12.6, 0.3)
  show('buyut', 12.95)
  draw('joko', 12.25, 0.35)
  show('joko', 12.65)
  draw('endang', 12.9, 0.25)
  show('endang', 13.2)
  draw('rina', 13.35, 0.4)
  show('rina', 13.75)
  draw('bayu', 13.6, 0.35)
  show('bayu', 13.95)
  draw('g2', 12.05, 0.45)
  draw('g2a', 12.5, 0.15)
  draw('g2b', 12.5, 0.15)
  show('kakek2', 12.65)
  show('nenek2', 12.65)
  draw('wati', 12.6, 0.35)
  show('wati', 13.0)
  draw('budi', 13.25, 0.25)
  show('budi', 13.55)
  draw('nadia', 13.75, 0.3)
  show('nadia', 14.1)
  // Dinda slides over as her husband marries in (the line to her stretches with her, as the app re-lays
  // out), then their daughter comes down from the two of them, then the cousins' children
  draw('dinda-far', 12.9, 0.55)
  for (const el of [p('dinda'), $('[data-l=dinda-drop]')]) at(el, [{ translate: '0 0' }, { translate: '-240px 0' }], 12.9, 0.55, 'ease-in-out')
  draw('arif', 13.5, 0.2)
  show('arif', 13.65)
  draw('kirana', 14.0, 0.3)
  show('kirana', 14.3)
  draw('fajar', 14.15, 0.3)
  show('fajar', 14.5)
  draw('dimas', 14.35, 0.3)
  show('dimas', 14.7)
  draw('raka', 14.35, 0.3)
  show('raka', 14.7)
  // 8. Everyone but Rizky fades out first, so the zoom back in moves only him
  for (const el of [$('.others'), $('.world > svg')]) at(el, [{ opacity: 1 }, { opacity: 0 }], 16.4, 0.5, 'ease-in')
  move(VIEW.start, 16.9, 1.3)
}

/** Back to the start: Rizky alone, everything else hidden. */
function reset(scene: HTMLElement) {
  scene.getAnimations({ subtree: true }).forEach((a) => a.cancel())
  q(scene, '.cam').style.transform = camera(VIEW.start)
}

/** For reduced motion: the core family, finished, as a still. */
function still(scene: HTMLElement) {
  q(scene, '.cam').style.transform = camera(VIEW.all)
  for (const c of ['hadi', 'siti', 'ratna', 'dinda', 'alif', 'aisyah']) q(scene, `[data-p=${c}]`).style.opacity = '1'
  for (const l of ['up', 'hadi', 'siti', 'ratna', 'dinda', 'dinda-drop', 'down', 'alif', 'aisyah'])
    q(scene, `[data-l=${l}]`).style.strokeDashoffset = '0'
}

export function SusunScene() {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const rels = relationships(DOC)

  useEffect(() => {
    const scene = ref.current!
    const shot = scene.parentElement!
    // The frame is drawn at 560 and scaled to its square
    const fit = new ResizeObserver(() => scene.style.setProperty('--s', String(shot.clientWidth / 560)))
    fit.observe(shot)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      still(scene)
      return () => fit.disconnect()
    }
    // Plays from the start when at least half of it is in view. When the next card slides over it, it
    // freezes where it is; when it leaves the screen, it goes back to the start for the next visit.
    let seen = false
    let covered = false
    let running = false
    let timer = 0
    const update = () => {
      const on = seen && !covered
      if (on === running) return
      running = on
      clearInterval(timer)
      if (on) {
        reset(scene)
        play(scene)
        timer = window.setInterval(() => {
          reset(scene)
          play(scene)
        }, LOOP * 1000)
      } else if (covered) scene.getAnimations({ subtree: true }).forEach((a) => a.pause())
      else reset(scene)
    }
    reset(scene)
    const inView = new IntersectionObserver(([e]) => ((seen = e.isIntersecting), update()), { threshold: 0.5 })
    inView.observe(scene)
    const next = scene.closest('.panel')?.nextElementSibling
    const over = new IntersectionObserver(([e]) => ((covered = e.isIntersecting), update()), { threshold: 0.5 })
    if (next) over.observe(next)
    return () => {
      fit.disconnect()
      inView.disconnect()
      over.disconnect()
      clearInterval(timer)
      reset(scene)
    }
  }, [])

  const card = (id: string, name: string, gender: Gender, x: number, y: number, deceased?: boolean) => (
    <div key={id} data-p={id} className={`card ${gender} ${id === DOC.rootId ? 'me' : ''} ${deceased ? 'deceased' : ''}`} style={{ left: x, top: y }}>
      <span className="av">{name[0]}</span>
      <span>
        <b>{name}</b>
        <small>{id === DOC.rootId ? t('viewpoint', { context: gender }) : label(t, rels[id][0])}</small>
      </span>
    </div>
  )
  const drawn = PEOPLE.filter((p) => p[3] !== undefined && p[0] !== DOC.rootId)
  return (
    <div className="scene" ref={ref} aria-hidden="true">
      <div className="cam">
        <div className="world">
          <svg width="560" height="560">
            {Object.entries(LINES).map(([k, d]) => (
              <path key={k} data-l={k} pathLength={1} d={d} />
            ))}
          </svg>
          <div className="others">{drawn.map(([id, name, gender, x, y, deceased]) => card(id, name, gender, x!, y!, deceased))}</div>
          <i className="ring" />
          {card('rizky', 'Rizky Pratama', 'male', 190, 300)}
          <span className="add pill b-parent" data-tap="280 276">
            <Plus size={15} strokeWidth={2.5} />
            {t('canvas.parent')}
          </span>
          <span className="add b-sibling" data-tap="160 328">
            <Plus size={11} strokeWidth={3} />
            <Users size={15} />
          </span>
          <span className="add b-spouse" data-tap="400 328">
            <Plus size={11} strokeWidth={3} />
            <Heart size={15} />
          </span>
          <span className="add pill b-child" data-tap="280 384">
            <Plus size={15} strokeWidth={2.5} />
            {t('canvas.child')}
          </span>
          <i className="tap" />
        </div>
      </div>
    </div>
  )
}
