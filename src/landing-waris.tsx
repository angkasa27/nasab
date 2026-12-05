import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Scale, Wallet, X } from 'lucide-react'
import { waris } from './model/faraid'
import { show } from './model/fraction'
import { formatNumber, settleEstate, splitAmount } from './model/format'
import { label, relationships } from './model/kinship'
import { FAMILY, camera, q, tools, useScene, type View } from './landing-scene'
import { LINES, POS } from './landing-mahram'

/*
 * The Waris card's scene, on the same family and layout as the Mahram one. Hadi is picked as the one who
 * died: the labels turn to be from him and every share and blocked badge appears at once. Then the app's
 * waris panel slides in over the tree: the total is typed and each heir's share gets its rupiah; back up,
 * the funeral costs and a debt are typed, what's taken off first shows, the amounts change, and the panel
 * scrolls on to who doesn't inherit and why. Under the panel the tree goes back to the start, and the
 * panel slides away. The shares, amounts, labels and reasons are the app's own.
 */

const DEAD = 'hadi'
const RESULT = waris(FAMILY, DEAD)
// What's typed into the panel, as digits
const TOTAL = '120000000'
const FUNERAL = '5000000'
const DEBTS = '15000000'
// Each heir's rupiah, from the total alone and then after the funeral costs and the debt
const AMOUNTS = [settleEstate(+TOTAL, 0, 0, 0), settleEstate(+TOTAL, +FUNERAL, +DEBTS, 0)].map(
  (e) => splitAmount(e.toHeirs, [...RESULT.heirs.map((h) => h.share), RESULT.baitulMal]).parts,
)
const TO_HEIRS = settleEstate(+TOTAL, +FUNERAL, +DEBTS, 0).toHeirs

const VIEW: View = [0.86, 270, 250] // Hadi's family: his mother above, his wife, his children and grandchildren
const SPEED = 0.8 // the whole scene at this fraction of the times written below
const LOOP = 20 * SPEED // seconds
const OFF = '600px 0' // the panel off the frame's right (it's drawn at 431 and scaled 1.3)

function play(scene: HTMLElement) {
  const { $, p, at } = tools(scene, VIEW, SPEED)
  const all = (sel: string) => [...scene.querySelectorAll<HTMLElement>(sel)]
  const labels = (toDead: boolean, t: number) => {
    for (const el of all('.card small:not(.alt)')) at(el, toDead ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], t, 0.3)
    for (const el of all('.card small.alt')) at(el, toDead ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], t, 0.3)
  }

  // 1. Hadi is picked as the one who died: a tap, the ring, and the labels turn to be from him
  const [x, y] = POS[DEAD]
  at($('.tap'), [{ left: `${x + 90}px`, top: `${y + 28}px`, opacity: 0.5, scale: 0.3 }, { left: `${x + 90}px`, top: `${y + 28}px`, opacity: 0, scale: 1.6 }], 0.8, 0.6, 'ease-out')
  at(p(DEAD), [{ scale: 1 }, { scale: 0.96 }, { scale: 1 }], 0.8, 0.3, 'ease-in-out')
  at($('.ring'), [{ left: `${x - 5}px`, top: `${y - 5}px`, opacity: 0, scale: 1.06 }, { left: `${x - 5}px`, top: `${y - 5}px`, opacity: 1, scale: 1 }], 0.95, 0.25, 'ease-out')
  labels(true, 1.1)
  // 2. Every share and every blocked badge at once, with the ring, as the app shows them on the tap
  for (const b of all('.badge')) at(b, [{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], 0.95, 0.25)

  // 3. The panel slides in over the tree, as in the app when someone is picked
  const sheet = $('.sheet')
  at(sheet, [{ translate: OFF }, { translate: '0 0' }], 3.0, 0.6)
  // Typing into a field: each moment (the placeholder with the caret, then each number as the app formats
  // it) shown in turn, then the number without the caret once the field is left. Returns when it's typed.
  const type = (key: string, t: number, step = 0.09) => {
    const inp = $(`[data-f=${key}]`)
    const [idle, ...steps] = [...q(inp, '.val').children]
    const end = t + 0.4 + (steps.length - 2) * step
    const focus = [{ borderColor: 'var(--line)', boxShadow: '0 0 0 0 transparent' }, { borderColor: 'var(--accent)', boxShadow: '0 0 0 3px var(--accent-soft)' }]
    at(inp, focus, t, 0.15)
    at(idle, [{ opacity: 1 }, { opacity: 0 }], t, 0.01)
    steps.forEach((el, i) => {
      const from = i === 0 ? t : i === steps.length - 1 ? end + 0.3 : t + 0.4 + (i - 1) * step
      at(el, [{ opacity: 1 }, { opacity: 1 }], from, 0.01)
      if (i < steps.length - 1) at(el, [{ opacity: 1 }, { opacity: 0 }], i < steps.length - 2 ? t + 0.4 + i * step : end + 0.3, 0.01)
    })
    at(inp, [...focus].reverse(), end + 0.3, 0.15)
    return end
  }
  // Opening something to its own height, and scrolling the panel
  const open = (el: HTMLElement, t: number, d = 0.35) => at(el, [{ height: '0px' }, { height: `${el.scrollHeight}px` }], t, d)
  const body = $('.sbody')
  const [grow, ledger, heirs, blocked] = [$('.grow'), $('.ledger'), $('.heirs'), $('.blocked')]
  const amounts = all('.amount')
  const [growH, ledgerH, amountH] = [grow.scrollHeight, ledger.scrollHeight, amounts[0].scrollHeight]
  let now = 0
  const scroll = (to: number, t: number, d = 0.7) => {
    at(body, [{ translate: `0 ${-now}px` }, { translate: `0 ${-to}px` }], t, d, 'cubic-bezier(.65, 0, .35, 1)')
    now = to
  }
  // 4. The total typed: the other amounts open under it, each heir's share gets its rupiah, and the panel
  //    scrolls down to them
  const typed = type('total', 3.9)
  open(grow, typed + 0.35)
  for (const el of amounts) open(el, typed + 0.35, 0.3)
  scroll(heirs.offsetTop + growH - 6, typed + 0.9)
  // 5. Back up: the funeral costs and a debt are typed, what's taken off first shows, and every share's
  //    rupiah changes to its part of what's left
  scroll(q(scene, '[data-f=total]').parentElement!.offsetTop - 10, typed + 3.0)
  const t2 = type('funeral', typed + 3.9, 0.08)
  const t3 = type('debts', t2 + 0.5, 0.08)
  open(ledger, t3 + 0.35)
  for (const el of all('.amount .a1')) at(el, [{ opacity: 1 }, { opacity: 0 }], t3 + 0.35, 0.2)
  for (const el of all('.amount .a2'))
    at(el, [{ opacity: 0, color: 'var(--accent)' }, { opacity: 1, color: 'var(--accent)', offset: 0.3 }, { opacity: 1, color: 'var(--text)' }], t3 + 0.35, 1.6)
  // 6. Down again: what's left for the heirs, each share of it, then who doesn't inherit and why
  scroll(ledger.offsetTop + growH - 6, t3 + 0.9)
  scroll(heirs.offsetTop + growH + ledgerH - 6, t3 + 2.6)
  scroll(blocked.offsetTop + growH + ledgerH + amounts.length * amountH - 6, t3 + 4.6)
  // 7. Under the panel the tree goes back to the start (nobody picked, no badges, the labels from Rizky),
  //    so when the panel slides away nothing is left on
  const out = t3 + 6.8
  at($('.ring'), [{ opacity: 1 }, { opacity: 0 }], out - 0.5, 0.01)
  for (const b of all('.badge')) at(b, [{ opacity: 1 }, { opacity: 0 }], out - 0.5, 0.01)
  labels(false, out - 0.5)
  at(sheet, [{ translate: '0 0' }, { translate: OFF }], out, 0.5, 'cubic-bezier(.4, 0, .6, 1)')
}

/** For reduced motion: Hadi picked, the labels from him, every badge on, as a still (the panel off). */
function still(scene: HTMLElement) {
  q(scene, '.cam').style.transform = camera(VIEW)
  const ring = q(scene, '.ring')
  Object.assign(ring.style, { left: `${POS[DEAD][0] - 5}px`, top: `${POS[DEAD][1] - 5}px`, opacity: '1' })
  for (const el of scene.querySelectorAll('.badge, .card small.alt')) (el as HTMLElement).style.opacity = '1'
  for (const el of scene.querySelectorAll('.card small:not(.alt)')) (el as HTMLElement).style.opacity = '0'
}

const SCENE = { start: VIEW, loop: LOOP, skip: 0.45, play, still }

/** One of the panel's amount fields, with every moment of its typing (if it's typed) stacked in it */
function Field({ id, label: text, placeholder, digits }: { id: string; label: string; placeholder?: string; digits?: string }) {
  const caret = <i className="caret" />
  return (
    <label className="field">
      <span className="flabel">{text}</span>
      <span className="inp" data-f={id}>
        <Wallet />
        <span className="val">
          <span className="idle">{placeholder && <i className="ph">{placeholder}</i>}</span>
          {digits && (
            <>
              <span>
                {caret}
                {placeholder && <i className="ph">{placeholder}</i>}
              </span>
              {[...digits].map((_, i) => (
                <span key={i}>
                  {formatNumber(+digits.slice(0, i + 1))}
                  {caret}
                </span>
              ))}
              <span>{formatNumber(+digits)}</span>
            </>
          )}
        </span>
      </span>
    </label>
  )
}

export function WarisScene() {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  useScene(ref, SCENE)
  const fromRizky = relationships(FAMILY, 'rizky')
  const fromDead = relationships(FAMILY, DEAD)
  const name = (id: string) => FAMILY.people[id].name
  // The app's badge for each heir and each one left out
  const marks: Record<string, { text: string; tone: string }> = {}
  for (const b of RESULT.blocked)
    marks[b.id] = {
      text: t(b.reason === 'not-muslim' ? 'app.badgeExcluded' : b.reason === 'nothing-left' ? 'app.badgeNothingLeft' : b.reason === 'arham' ? 'app.badgeArham' : 'app.badgeBlocked'),
      tone: 'muted',
    }
  for (const h of RESULT.heirs) marks[h.id] = { text: show(h.share), tone: 'accent' }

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
            const { gender, deceased } = FAMILY.people[id]
            return (
              <div key={id} data-p={id} className={`card ${gender} ${deceased ? 'deceased' : ''}`} style={{ left: POS[id][0], top: POS[id][1] }}>
                <span className="av">{name(id)![0]}</span>
                <span>
                  <b>{name(id)}</b>
                  <small>{id === 'rizky' ? t('viewpoint', { context: gender }) : label(t, fromRizky[id][0])}</small>
                  <small className="alt">{id === DEAD ? t('app.deceasedPerson') : label(t, fromDead[id][0])}</small>
                </span>
                {marks[id] && <i className={`badge ${marks[id].tone}`}>{marks[id].text}</i>}
              </div>
            )
          })}
          <i className="tap" />
        </div>
      </div>

      {/* The app's waris panel (WarisPanel.tsx), as it shows for Hadi */}
      <div className="sheet">
        <div className="sbody">
          <header className="phead">
            <span className="hicon">
              <Scale />
            </span>
            <span className="who">
              <b>{name(DEAD)}</b>
              <span>{t('waris.headIfDiedToday')}</span>
            </span>
            <span className="x">
              <X />
            </span>
          </header>
          <section>
            <div className="seg">
              <span className="on">{t('waris.syafii')}</span>
              <span>{t('waris.khi')}</span>
            </div>
            <Field id="total" label={t('waris.total')} placeholder={t('waris.totalPlaceholder')} digits={TOTAL} />
            <div className="grow">
              <div>
                <Field id="funeral" label={t('waris.funeral')} digits={FUNERAL} />
                <Field id="debts" label={t('waris.debts')} digits={DEBTS} />
                <Field id="bequest" label={t('waris.bequest')} />
                <p className="meta">{t('waris.bequestHint')}</p>
              </div>
            </div>
          </section>
          <div className="ledger">
            <section>
              <h3>{t('waris.fromEstate')}</h3>
              <dl>
                <dt>{t('waris.estate')}</dt>
                <dd>{formatNumber(+TOTAL)}</dd>
                <dt>{t('waris.funeral')}</dt>
                <dd>−{formatNumber(+FUNERAL)}</dd>
                <dt>{t('waris.debts')}</dt>
                <dd>−{formatNumber(+DEBTS)}</dd>
                <dt className="total-row">{t('waris.toHeirs')}</dt>
                <dd className="total-row">{formatNumber(TO_HEIRS)}</dd>
              </dl>
            </section>
          </div>
          <section className="heirs">
            <h3>{t('waris.heirs')}</h3>
            <ul className="rows">
              {RESULT.heirs.map((h, i) => (
                <li key={h.id}>
                  <div className="row-head">
                    <b>{name(h.id)}</b>
                    <span className="share">{show(h.share)}</span>
                  </div>
                  <div className="meta">{t('waris.roleAndBasis', { role: t(`role_${h.role}`), basis: t(`basis_${h.basis}`) })}</div>
                  <div className="amount">
                    <span className="a1">{formatNumber(AMOUNTS[0][i])}</span>
                    <span className="a2">{formatNumber(AMOUNTS[1][i])}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section className="blocked">
            <h3>{t('waris.notInheriting')}</h3>
            <ul className="rows quiet">
              {RESULT.blocked.map((b) => (
                <li key={b.id + b.reason}>
                  <div className="row-head">
                    <b>{name(b.id)}</b>
                    <span className="meta">{label(t, fromDead[b.id][0])}</span>
                  </div>
                  <div className="meta">
                    {b.reason === 'blocked' ? (b.by ? t('blocked_blocked', { by: name(b.by) }) : t('blocked_blocked_nobody')) : t(`blocked_${b.reason}`)}
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <p className="steps">{t('waris.howCalculated')}</p>
          </section>
          <section>
            <p className="meta">{t('waris.disclaimer')}</p>
          </section>
        </div>
      </div>
    </div>
  )
}
