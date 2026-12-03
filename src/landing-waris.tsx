import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { waris } from './model/faraid'
import { show } from './model/fraction'
import { label, relationships } from './model/kinship'
import { FAMILY, camera, q, tools, useScene, type View } from './landing-scene'
import { LINES, POS } from './landing-mahram'

/*
 * The Waris card's scene, on the same family and layout as the Mahram one. Hadi is picked as the one who
 * died: the labels turn to be from him and every share and blocked badge appears at once. Then a closer
 * look at three of them, each tooltip saying why: his wife's fixed 1/8, his daughter's half of his son's
 * rest, his grandson blocked by his son. The shares, labels and reasons are the app's own.
 */

const DEAD = 'hadi'
const RESULT = waris(FAMILY, DEAD)
// The cards whose tooltip shows, in order
const TIPS = ['siti', 'dinda', 'alif']

const VIEW: Record<string, View> = {
  core: [0.86, 270, 250], // Hadi's family: his mother above, his wife, his children and grandchildren
  // a little closer on each card whose tooltip shows, the tooltip in frame
  siti: [1.15, 390, 150],
  dinda: [1.15, 40, 290],
  alif: [1.15, 290, 450],
}
const SPEED = 0.8 // the whole scene at this fraction of the times written below
const LOOP = 13.5 * SPEED // seconds

function play(scene: HTMLElement) {
  const { $, p, at, move } = tools(scene, VIEW.core, SPEED)
  const badges = scene.querySelectorAll('.badge')
  const labels = (toDead: boolean, t: number) => {
    for (const el of scene.querySelectorAll('.card small:not(.alt)')) at(el, toDead ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], t, 0.3)
    for (const el of scene.querySelectorAll('.card small.alt')) at(el, toDead ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], t, 0.3)
  }
  const tip = (id: string, t: number, d: number) => {
    const el = $(`[data-t=${id}]`)
    at(el, [{ opacity: 0, translate: '-50% calc(-100% + 4px)' }, { opacity: 1, translate: '-50% -100%' }], t, 0.2, 'ease-out')
    at(el, [{ opacity: 1 }, { opacity: 0 }], t + d, 0.15, 'ease-in')
  }

  // 1. Hadi is picked as the one who died: a tap, the ring, and the labels turn to be from him
  const [x, y] = POS[DEAD]
  at($('.tap'), [{ left: `${x + 90}px`, top: `${y + 28}px`, opacity: 0.5, scale: 0.3 }, { left: `${x + 90}px`, top: `${y + 28}px`, opacity: 0, scale: 1.6 }], 0.8, 0.6, 'ease-out')
  at(p(DEAD), [{ scale: 1 }, { scale: 0.96 }, { scale: 1 }], 0.8, 0.3, 'ease-in-out')
  at($('.ring'), [{ left: `${x - 5}px`, top: `${y - 5}px`, opacity: 0, scale: 1.06 }, { left: `${x - 5}px`, top: `${y - 5}px`, opacity: 1, scale: 1 }], 0.95, 0.25, 'ease-out')
  labels(true, 1.1)
  // 2. Every share and every blocked badge at once
  for (const b of badges) at(b, [{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], 1.8, 0.25)
  // 3. A little closer on one card of each kind, and its tooltip says why
  move(VIEW.siti, 3.0, 1.0)
  tip('siti', 3.9, 1.6)
  move(VIEW.dinda, 5.7, 1.1)
  tip('dinda', 6.7, 1.6)
  move(VIEW.alif, 8.5, 1.0)
  tip('alif', 9.4, 1.7)
  // 4. Back to the start: the badges off, the labels from Rizky again, the view out
  at($('.ring'), [{ opacity: 1 }, { opacity: 0 }], 11.3, 0.2, 'ease-in')
  for (const b of badges) at(b, [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.6 }], 11.3, 0.2, 'ease-in')
  labels(false, 11.4)
  move(VIEW.core, 11.5, 1.2)
}

/** For reduced motion: Hadi picked, the labels from him, every badge on, as a still. */
function still(scene: HTMLElement) {
  q(scene, '.cam').style.transform = camera(VIEW.core)
  const ring = q(scene, '.ring')
  Object.assign(ring.style, { left: `${POS[DEAD][0] - 5}px`, top: `${POS[DEAD][1] - 5}px`, opacity: '1' })
  for (const el of scene.querySelectorAll('.badge, .card small.alt')) (el as HTMLElement).style.opacity = '1'
  for (const el of scene.querySelectorAll('.card small:not(.alt)')) (el as HTMLElement).style.opacity = '0'
}

const SCENE = { start: VIEW.core, loop: LOOP, play, still }

export function WarisScene() {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  useScene(ref, SCENE)
  const fromRizky = relationships(FAMILY, 'rizky')
  const fromDead = relationships(FAMILY, DEAD)
  // The app's badge and tooltip for each heir and each one left out
  const marks: Record<string, { text: string; tip: string; tone: string }> = {}
  for (const b of RESULT.blocked)
    marks[b.id] = {
      text: t(b.reason === 'not-muslim' ? 'app.badgeExcluded' : b.reason === 'nothing-left' ? 'app.badgeNothingLeft' : b.reason === 'arham' ? 'app.badgeArham' : 'app.badgeBlocked'),
      tip: b.reason === 'blocked' && b.by ? t('blocked_blocked', { by: FAMILY.people[b.by].name }) : t(`blocked_${b.reason}`),
      tone: 'muted',
    }
  for (const h of RESULT.heirs)
    marks[h.id] = { text: show(h.share), tip: t('waris.roleAndBasis', { role: t(`role_${h.role}`), basis: t(`basis_${h.basis}`) }), tone: 'accent' }

  return (
    <div className="scene mahram waris" ref={ref} aria-hidden="true">
      <div className="cam">
        <div className="world">
          <svg width="560" height="560">
            {LINES.map((d) => (
              <path key={d} d={d} />
            ))}
          </svg>
          <i className="ring" />
          {Object.keys(POS).map((id) => {
            const { name, gender, deceased } = FAMILY.people[id]
            return (
              <div key={id} data-p={id} className={`card ${gender} ${deceased ? 'deceased' : ''}`} style={{ left: POS[id][0], top: POS[id][1] }}>
                <span className="av">{name![0]}</span>
                <span>
                  <b>{name}</b>
                  <small>{id === 'rizky' ? t('viewpoint', { context: gender }) : label(t, fromRizky[id][0])}</small>
                  <small className="alt">{id === DEAD ? t('app.deceasedPerson') : label(t, fromDead[id][0])}</small>
                </span>
                {marks[id] && <i className={`badge ${marks[id].tone}`}>{marks[id].text}</i>}
              </div>
            )
          })}
          {TIPS.map((id) => (
            <span key={id} className="tip" data-t={id} style={{ left: POS[id][0] + 142, top: POS[id][1] - 16 }}>
              {marks[id].tip}
            </span>
          ))}
          <i className="tap" />
        </div>
      </div>
    </div>
  )
}
