import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Heart, Plus, Users } from 'lucide-react'
import { label, relationships } from './model/kinship'
import { FAMILY, camera, q, tools, useScene, type View } from './landing-scene'

/*
 * The Susun card's scene: someone builds a family in the editor. Rizky is selected, adds his parents,
 * his wife, his sister and two children, then the wider family grows in, and it all fades back to him.
 */

// Where each card sits, as the family is at the end (Dinda has slid over for Arif)
const POS: Record<string, [number, number]> = {
  rizky: [190, 300],
  hadi: [80, 140],
  siti: [300, 140],
  ratna: [430, 300],
  dinda: [-50, 300],
  alif: [200, 460],
  aisyah: [420, 460],
  buyut: [-150, -180],
  kakek1: [-150, -20],
  nenek1: [70, -20],
  kakek2: [310, -20],
  nenek2: [530, -20],
  endang: [-640, 140],
  joko: [-400, 140],
  wati: [540, 140],
  budi: [780, 140],
  bayu: [-760, 300],
  rina: [-520, 300],
  arif: [-50, 300],
  nadia: [660, 300],
  dimas: [-760, 460],
  fajar: [-520, 460],
  kirana: [-170, 460],
  raka: [660, 460],
}

// Every family's crossbar sits halfway between the parents' row and the children's.
// The lines, with corners rounded like the app's (10px). A branch that leaves a line already drawn starts
// a little way back along it, so it curves away from it.
const LINES: Record<string, string> = {
  up: 'M280 300V168',
  hadi: 'M280 168H260',
  siti: 'M280 168H300',
  ratna: 'M370 328H430',
  dinda: 'M280 238 Q280 248 270 248 L50 248',
  'dinda-drop': 'M50 248Q40 248 40 258L40 300',
  // when Arif joins, the line to Dinda stretches left as she slides over to make room
  'dinda-far': 'M50 248L-190 248',
  down: 'M400 328V398',
  alif: 'M400 398 Q400 408 390 408 L300 408 Q290 408 290 418 L290 460',
  aisyah: 'M400 398 Q400 408 410 408 L500 408 Q510 408 510 418 L510 460',
  g1: 'M170 140 L170 98 Q170 88 160 88 L60 88 Q50 88 50 78 L50 8',
  g1a: 'M50 8H30',
  g1b: 'M50 8H70',
  buyut: 'M-60 -20V-124',
  joko: 'M50 78 Q50 88 40 88 L-300 88 Q-310 88 -310 98 L-310 140',
  endang: 'M-400 168H-460',
  rina: 'M-430 168V300',
  bayu: 'M-430 238 Q-430 248 -440 248 L-660 248 Q-670 248 -670 258 L-670 300',
  g2: 'M390 140 L390 98 Q390 88 400 88 L500 88 Q510 88 510 78 L510 8',
  g2a: 'M510 8H490',
  g2b: 'M510 8H530',
  wati: 'M510 78 Q510 88 520 88 L620 88 Q630 88 630 98 L630 140',
  budi: 'M720 168H780',
  nadia: 'M750 168V300',
  dimas: 'M-670 356V460',
  fajar: 'M-430 356V460',
  arif: 'M-110 328H-50',
  kirana: 'M-80 328V460',
  raka: 'M750 356V460',
}

/*
 * The camera puts a point of the family (x, y) in the middle of the 560 frame at a zoom (s). After each
 * add it ends on Rizky and whoever was just added, with his side buttons inside the frame too.
 */
const VIEW: Record<string, View> = {
  start: [1.5, 280, 328], // Rizky alone
  parents: [1.1, 280, 248], // with his parents; the next two only slide sideways from here
  spouse: [1.1, 374, 248],
  sibling: [1.1, 160, 248],
  children: [1.05, 400, 408],
  all: [0.76, 280, 328], // everyone so far
  grown: [0.72, 280, 215], // the wider family, centred on Rizky's; the sides hang off
}
const LOOP = 18.7 // seconds

function play(scene: HTMLElement) {
  const { $, p, at, move } = tools(scene, VIEW.start)
  const show = (id: string, t: number) => at(p(id), [{ opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1 }], t, 0.3)
  const draw = (l: string, t: number, d: number) => at($(`[data-l=${l}]`), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], t, d, 'ease-in-out')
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

/** For reduced motion: the core family, finished, as a still. */
function still(scene: HTMLElement) {
  q(scene, '.cam').style.transform = camera(VIEW.all)
  for (const c of ['hadi', 'siti', 'ratna', 'dinda', 'alif', 'aisyah']) q(scene, `[data-p=${c}]`).style.opacity = '1'
  for (const l of ['up', 'hadi', 'siti', 'ratna', 'dinda', 'dinda-drop', 'down', 'alif', 'aisyah'])
    q(scene, `[data-l=${l}]`).style.strokeDashoffset = '0'
}

const SCENE = { start: VIEW.start, loop: LOOP, skip: 0.4, play, still }

export function SusunScene() {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const rels = relationships(FAMILY)

  useScene(ref, SCENE)

  const card = (id: string) => {
    const { name, gender, deceased } = FAMILY.people[id]
    const me = id === FAMILY.rootId
    return (
      <div key={id} data-p={id} className={`card ${gender} ${me ? 'me' : ''} ${deceased ? 'deceased' : ''}`} style={{ left: POS[id][0], top: POS[id][1] }}>
        <span className="av">{name![0]}</span>
        <span>
          <b>{name}</b>
          <small>{me ? t('viewpoint', { context: gender }) : label(t, rels[id][0])}</small>
        </span>
      </div>
    )
  }
  return (
    <div className="scene susun" ref={ref} aria-hidden="true">
      <div className="cam">
        <div className="world">
          <svg width="560" height="560">
            {Object.entries(LINES).map(([k, d]) => (
              <path key={k} data-l={k} pathLength={1} d={d} />
            ))}
          </svg>
          <div className="others">{Object.keys(POS).filter((id) => id !== FAMILY.rootId).map(card)}</div>
          <i className="ring" />
          {card('rizky')}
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
