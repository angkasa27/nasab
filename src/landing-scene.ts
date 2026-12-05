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
 * as soon as the frame comes on screen, and stops (back to `start`, for the next visit) once the next
 * card fully covers it or it's off screen. With reduced motion it shows `still` instead.
 */
export function useScene(ref: RefObject<HTMLDivElement | null>, scene: { start: View; loop: number; skip: number; play: (el: HTMLElement) => void; still: (el: HTMLElement) => void }) {
  const { start, loop, skip, play, still } = scene
  useEffect(() => {
    const el = ref.current!
    const shot = el.parentElement!
    const fit = new ResizeObserver(() => el.style.setProperty('--s', String(shot.clientWidth / 560)))
    fit.observe(shot)
    const reset = () => {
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
    let timer = 0
    const update = () => {
      // A sliver left showing above the next card counts as covered (on phones the card peeks 14px, its
      // padding is 10, so 4px of the frame would keep it playing behind)
      const covered = !!next && next.getBoundingClientRect().top <= el.getBoundingClientRect().top + 8
      const on = seen && !covered
      if (on === running) return
      running = on
      clearInterval(timer)
      reset()
      if (!on) return
      // The timeline opens with a still moment; `skip` starts it just before the first move
      const run = () => (reset(), play(el), el.getAnimations({ subtree: true }).forEach((a) => (a.currentTime = skip * 1000)))
      run()
      timer = window.setInterval(run, (loop - skip) * 1000)
    }
    reset()
    const inView = new IntersectionObserver(([e]) => ((seen = e.isIntersecting), update()))
    inView.observe(el)
    addEventListener('scroll', update, { passive: true })
    return () => {
      fit.disconnect()
      inView.disconnect()
      removeEventListener('scroll', update)
      clearInterval(timer)
      reset()
    }
  }, [ref, start, loop, skip, play, still])
}
