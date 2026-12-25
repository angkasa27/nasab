import { useEffect, type RefObject } from 'react'
import type { Gender, Person, TreeDoc } from './model/types'

/*
 * What the landing page's mode scenes share (landing-susun.tsx, landing-mahram.tsx): the family they show,
 * a camera over it, and playing only while the scene can be seen.
 */

// [id, name, gender, deceased]. The nameless are only there to make the tree whole (a cousin's spouse,
// say) and are never drawn.
const PEOPLE: [string, string, Gender, boolean?][] = [
  ['rizky', 'Rizky Pratama', 'male'],
  ['hadi', 'Hadi Susanto', 'male'],
  ['siti', 'Siti Aminah', 'female'],
  ['ratna', 'Ratna Sari', 'female'],
  ['dinda', 'Dinda Ayu', 'female'],
  ['alif', 'Ahmad Alif', 'male'],
  ['aisyah', 'Aisyah Zahra', 'female'],
  // The wider family. Uneven on purpose: Hadi's side is bigger (a brother with a wife and two children,
  // a great-grandfather), Siti's smaller (a sister, her husband, one child).
  ['buyut', 'Kartodiharjo', 'male', true],
  ['kakek1', 'Soedarmo', 'male', true],
  ['nenek1', 'Sukarti', 'female'],
  ['kakek2', 'Kartono', 'male'],
  ['nenek2', 'Sumirah', 'female'],
  ['endang', 'Endang Sari', 'female'],
  ['joko', 'Joko Purnomo', 'male'],
  ['wati', 'Wati Lestari', 'female'],
  ['budi', 'Budi Santoso', 'male'],
  ['bayu', 'Bayu Purnomo', 'male'],
  ['rina', 'Rina Purnomo', 'female'],
  ['arif', 'Arif Wibowo', 'male'],
  ['nadia', 'Nadia Santoso', 'female'],
  ['dimas', 'Dimas Purnomo', 'male'],
  ['fajar', 'Fajar Hidayat', 'male'],
  ['kirana', 'Kirana Putri', 'female'],
  ['raka', 'Raka Santoso', 'male'],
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
/** The family as a real tree, so labels and marks come from the app's own code. */
export const FAMILY: TreeDoc = {
  rootId: 'rizky',
  people: Object.fromEntries(
    PEOPLE.map(([id, name, gender, deceased = false]): [string, Person] => [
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

/** The camera puts a point of the family (x, y) in the middle of the 560 frame at a zoom (s). */
export type View = [number, number, number]
export const camera = ([s, x, y]: View) => `translate(${280 - s * x}px, ${280 - s * y}px) scale(${s})`
/** An element of the scene (no generics: the i18n test would read <…> as text) */
export const q = (scene: Element, sel: string) => scene.querySelector(sel) as HTMLElement
const EASE = 'cubic-bezier(.2, .8, .2, 1)'

/**
 * A scene's tools. `at` animates an element from second `t` for `d` seconds (made in time order, so a later
 * animation wins over an earlier one on the same element); `speed` scales every time. `move` takes the
 * camera from wherever it is to a view. The path is worked out here rather than left to the browser,
 * which blends the transform in a straight line: the zoom then runs fast and crawls, and the point it
 * heads for swims sideways. Here the zoom changes at a steady rate and the middle slides straight.
 */
export function tools(scene: HTMLElement, start: View, speed = 1) {
  const at = (el: Element, keyframes: Keyframe[], t: number, d: number, easing = EASE) =>
    el.animate(keyframes, { delay: t * speed * 1000, duration: d * speed * 1000, fill: 'forwards', easing })
  let from = start
  const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2)
  const move = (view: View, t: number, d: number) => {
    const [s0, x0, y0] = from
    const [s1, x1, y1] = view
    from = view
    const frames = Array.from({ length: 49 }, (_, i) => {
      const k = ease(i / 48)
      return { transform: camera([s0 * (s1 / s0) ** k, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k]) }
    })
    at(q(scene, '.cam'), frames, t, d, 'linear')
  }
  return { $: (sel: string) => q(scene, sel), p: (id: string) => q(scene, `[data-p=${id}]`), at, move }
}

/**
 * Runs a scene in its card. The frame is drawn at 560 and scaled to its square. It plays from the start
 * the first time its frame is on screen and the page has stopped scrolling. Starting makes a few hundred
 * animations at once, so it happens once: after that, whenever it's off screen, mostly under the next
 * card (HOLD) or the page is scrolling, it freezes where it is, and carries on from there. With reduced
 * motion it shows `still`.
 */
const HOLD = 2 / 3
export function useScene(ref: RefObject<HTMLDivElement | null>, scene: { start: View; loop: number; skip: number; play: (el: HTMLElement) => void; still: (el: HTMLElement) => void }) {
  const { start, loop, skip, play, still } = scene
  useEffect(() => {
    const el = ref.current!
    const shot = el.parentElement!
    const fit = new ResizeObserver(() => el.style.setProperty('--s', String(shot.clientWidth / 560)))
    fit.observe(shot)
    // What's held (by a scroll, the next card, or being off screen), to carry on later. Only those: play() on a finished
    // animation replays it.
    let paused: Animation[] = []
    const reset = () => {
      paused = []
      el.getAnimations({ subtree: true }).forEach((a) => a.cancel())
      q(el, '.cam').style.transform = camera(start)
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      still(el)
      return () => fit.disconnect()
    }
    const next = el.closest('.panel')?.nextElementSibling
    let seen = false
    let running = false
    // One loop. The timeline opens with a still moment; `skip` starts it just before the first move. The
    // loop's clock is an empty animation on the scene, so holding the scene's animations holds it too.
    const run = () => {
      reset()
      play(el)
      el.getAnimations({ subtree: true }).forEach((a) => (a.currentTime = skip * 1000))
      el.animate([], { duration: (loop - skip) * 1000 }).onfinish = run
    }
    const hold = () => {
      if (running && !paused.length) paused = el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running')
      paused.forEach((a) => a.pause())
    }
    const release = () => {
      paused.forEach((a) => a.play())
      paused = []
    }
    const update = () => {
      const frame = shot.getBoundingClientRect()
      const nextTop = next ? next.getBoundingClientRect().top : Infinity
      const covered = !seen || nextTop <= frame.top + frame.height * (1 - HOLD)
      if (!running) {
        if (covered) return // not started yet: wait until it's on screen and uncovered
        running = true
        run()
      }
      if (covered) hold()
      else release()
    }
    // Scrolling past the cards is the busy part (sticky cards and their shrink), so the scene holds
    // still until the page stops, then carries on where it was. Nothing is measured while it scrolls.
    let settle = 0
    const onScroll = () => {
      if (!seen) return // off screen: already held, and the observer says when it's back
      hold()
      clearTimeout(settle)
      settle = window.setTimeout(update, 150)
    }
    reset()
    // Gone: freeze now. Back: carry on (or start) once the page settles; the scroll may go on.
    const inView = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting
      clearTimeout(settle)
      if (!seen) update()
      else settle = window.setTimeout(update, 150)
    })
    inView.observe(el)
    addEventListener('scroll', onScroll, { passive: true })
    return () => {
      fit.disconnect()
      inView.disconnect()
      removeEventListener('scroll', onScroll)
      clearTimeout(settle)
      reset()
    }
  }, [ref, start, loop, skip, play, still])
}
