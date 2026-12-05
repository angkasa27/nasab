import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { label, relationships } from './model/kinship'
import { mahram } from './model/mahram'
import { FAMILY, camera, q, tools, useScene, type View } from './landing-scene'

/*
 * The Mahram card's scene, on the family the Susun card built. Rizky is picked and his mahram are marked
 * as a wave spreads out from him, nearest first; a look along each side shows who is and isn't (his
 * uncle's wife and his cousins aren't). Then Ratna is picked: the labels turn to be from her, and her
 * mahram are marked, her father-in-law through marriage. The marks, labels and reasons are the app's own.
 */

// Where each card sits. Dinda beside Rizky this time, her husband on her far side, and Joko's family one
// card further out so their line doesn't run over Arif.
export const POS: Record<string, [number, number]> = {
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
  arif: [-290, 300],
  nadia: [660, 300],
  dimas: [-760, 460],
  fajar: [-520, 460],
  kirana: [-170, 460],
  raka: [660, 460],
}
// Every family's crossbar halfway between the parents' row and the children's, corners rounded 10px
export const LINES = [
  'M280 300V168',
  'M260 168H300',
  'M370 328H430',
  'M280 238 Q280 248 270 248 L50 248',
  'M50 248Q40 248 40 258L40 300',
  'M400 328V398',
  'M400 398 Q400 408 390 408 L300 408 Q290 408 290 418 L290 460',
  'M400 398 Q400 408 410 408 L500 408 Q510 408 510 418 L510 460',
  'M170 140 L170 98 Q170 88 160 88 L60 88 Q50 88 50 78 L50 8',
  'M30 8H70',
  'M-60 -20V-124',
  'M50 78 Q50 88 40 88 L-300 88 Q-310 88 -310 98 L-310 140',
  'M-400 168H-460',
  'M-430 168V300',
  'M-430 238 Q-430 248 -440 248 L-660 248 Q-670 248 -670 258 L-670 300',
  'M390 140 L390 98 Q390 88 400 88 L500 88 Q510 88 510 78 L510 8',
  'M490 8H530',
  'M510 78 Q510 88 520 88 L620 88 Q630 88 630 98 L630 140',
  'M720 168H780',
  'M750 168V300',
  'M-670 356V460',
  'M-430 356V460',
  'M-110 328H-50',
  'M-80 328V460',
  'M750 356V460',
]
const VIEWERS = ['rizky', 'ratna'] as const
type Viewer = (typeof VIEWERS)[number]
// Whose badge each tooltip explains
const TIPS: [Viewer, string][] = [
  ['rizky', 'siti'],
  ['rizky', 'wati'],
  ['ratna', 'hadi'],
]
const MARKS = Object.fromEntries(
  VIEWERS.map((v) => [v, Object.fromEntries(Object.entries(mahram(FAMILY, v)).filter(([id]) => id in POS))]),
) as Record<Viewer, ReturnType<typeof mahram>>
const TONE = { mahram: 'good', 'non-mahram': 'muted', 'cannot-marry-now': 'warn' } as const

const VIEW: Record<string, View> = {
  core: [0.86, 270, 250], // Rizky's family and the grandparents' row
  left: [0.9, -360, 238], // Hadi's side: Endang (with room to her left), Joko, Rina
  right: [0.9, 580, 238], // Siti's side: Wati, the other grandmother, Nadia
  ratna: [0.86, 290, 238], // Ratna's family, with the grandparents' row
}
const SPEED = 0.7 // the whole scene at this fraction of the times written below
const LOOP = 18 * SPEED // seconds
const WAVE = 520 // px a second, before SPEED
const centre = (id: string) => [POS[id][0] + 90, POS[id][1] + 28]

function play(scene: HTMLElement) {
  const { $, p, at, move } = tools(scene, VIEW.core, SPEED)
  const badges = (v: Viewer) => [...scene.querySelectorAll(`[data-b=${v}]`)]
  // Picking someone: a tap on their card, the ring, and a wave spreading out from them. Each badge pops
  // as the wave reaches its card, so the nearest are marked first.
  const pick = (v: Viewer, t: number) => {
    const [cx, cy] = centre(v)
    const [x, y] = [`${cx}px`, `${cy}px`]
    at($('.tap'), [{ left: x, top: y, opacity: 0.5, scale: 0.3 }, { left: x, top: y, opacity: 0, scale: 1.6 }], t, 0.6, 'ease-out')
    at(p(v), [{ scale: 1 }, { scale: 0.96 }, { scale: 1 }], t, 0.3, 'ease-in-out')
    const [rx, ry] = [`${POS[v][0] - 5}px`, `${POS[v][1] - 5}px`]
    at($('.ring'), [{ left: rx, top: ry, opacity: 0, scale: 1.06 }, { left: rx, top: ry, opacity: 1, scale: 1 }], t + 0.15, 0.25, 'ease-out')
    at($('.wave'), [{ left: x, top: y, scale: 0, opacity: 0.9 }, { left: x, top: y, scale: 1, opacity: 0 }], t + 0.3, 1000 / WAVE, 'linear')
    for (const b of badges(v)) {
      const [bx, by] = centre(b.parentElement!.dataset.p!)
      at(b, [{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], t + 0.3 + Math.hypot(bx - cx, by - cy) / WAVE, 0.25)
    }
  }
  const unpick = (v: Viewer, t: number) => {
    at($('.ring'), [{ opacity: 1 }, { opacity: 0 }], t, 0.2, 'ease-in')
    for (const b of badges(v)) at(b, [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.6 }], t, 0.2, 'ease-in')
  }
  // The labels turn to be from Ratna (to) or back to Rizky
  const labels = (toRatna: boolean, t: number) => {
    for (const el of scene.querySelectorAll('.card small:not(.alt)')) at(el, toRatna ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], t, 0.3)
    for (const el of scene.querySelectorAll('.card small.alt')) at(el, toRatna ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], t, 0.3)
  }
  // The app's tooltip over a badge: the relationship, and why
  const tip = (id: string, t: number, d: number) => {
    const el = $(`[data-t=${id}]`)
    at(el, [{ opacity: 0, translate: '-50% calc(-100% + 4px)' }, { opacity: 1, translate: '-50% -100%' }], t, 0.2, 'ease-out')
    at(el, [{ opacity: 1 }, { opacity: 0 }], t + d, 0.15, 'ease-in')
  }

  // 1. The finished tree. Rizky is picked: his mahram are marked, nearest first, and one says why.
  pick('rizky', 0.8)
  tip('siti', 2.3, 1.5)
  // 2. A look along each side: on Hadi's, his uncle's wife is "Bibi" but not mahram; on Siti's, his aunt
  //    is, and his cousin isn't.
  move(VIEW.left, 4.0, 1.1)
  move(VIEW.right, 7.3, 1.4)
  tip('wati', 8.9, 1.4)
  // 3. Ratna is picked: the labels turn to be from her, and her mahram are marked, Hadi through marriage
  move(VIEW.ratna, 11.6, 1.1)
  unpick('rizky', 12.6)
  pick('ratna', 12.8)
  labels(true, 12.9)
  tip('hadi', 14, 1.8)
  // 4. Back to the start: nobody picked, the labels from Rizky again, the view on his family
  unpick('ratna', 16.4)
  labels(false, 16.5)
  move(VIEW.core, 16.5, 1.2)
}

/** For reduced motion: Rizky picked, his family's badges on, as a still. */
function still(scene: HTMLElement) {
  q(scene, '.cam').style.transform = camera(VIEW.core)
  q(scene, '.ring').style.opacity = '1'
  for (const b of scene.querySelectorAll('[data-b=rizky]')) (b as HTMLElement).style.opacity = '1'
}

const SCENE = { start: VIEW.core, loop: LOOP, skip: 0.35, play, still }

export function MahramScene() {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  useScene(ref, SCENE)
  const rels = Object.fromEntries(VIEWERS.map((v) => [v, relationships(FAMILY, v)])) as Record<Viewer, ReturnType<typeof relationships>>
  // A card's label as seen from someone: their relationship, or "viewpoint" on their own card
  const rel = (id: string, from: Viewer) => (id === from ? t('viewpoint', { context: FAMILY.people[id].gender }) : label(t, rels[from][id][0]))

  return (
    <div className="scene mahram" ref={ref} aria-hidden="true">
      <div className="cam">
        <div className="world">
          <svg width="560" height="560">
            {LINES.map((d) => (
              <path key={d} d={d} />
            ))}
          </svg>
          <i className="wave" />
          <i className="ring" />
          {Object.keys(POS).map((id) => {
            const { name, gender, deceased } = FAMILY.people[id]
            const v = VIEWERS.find((v) => MARKS[v][id])
            return (
              <div key={id} data-p={id} className={`card ${gender} ${deceased ? 'deceased' : ''}`} style={{ left: POS[id][0], top: POS[id][1] }}>
                <span className="av">{name![0]}</span>
                <span>
                  <b>{name}</b>
                  <small>{rel(id, 'rizky')}</small>
                  <small className="alt">{rel(id, 'ratna')}</small>
                </span>
                {v && (
                  <i className={`badge ${TONE[MARKS[v][id].status]}`} data-b={v}>
                    {t(`mahram_${MARKS[v][id].status}`)}
                  </i>
                )}
              </div>
            )
          })}
          {TIPS.map(([v, id]) => (
            <span key={id} className="tip" data-t={id} style={{ left: POS[id][0] + 142, top: POS[id][1] - 16 }}>
              {t('app.mahramTip', { who: label(t, rels[v][id][0]), basis: t(`basis_${MARKS[v][id].basis}`) })}
            </span>
          ))}
          <i className="tap" />
        </div>
      </div>
    </div>
  )
}
