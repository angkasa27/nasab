/** Exact fractions for inheritance shares. Always reduced, denominator positive. */
export interface Q {
  n: number
  d: number
}

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b))
export const lcm = (a: number, b: number) => (a / gcd(a, b)) * b

export function q(n: number, d = 1): Q {
  if (d === 0) throw new Error('zero denominator')
  const g = gcd(n, d) || 1
  const s = d < 0 ? -1 : 1
  return { n: (s * n) / g, d: (s * d) / g }
}

export const ZERO = q(0)
export const ONE = q(1)
export const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d)
export const sub = (a: Q, b: Q) => q(a.n * b.d - b.n * a.d, a.d * b.d)
export const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d)
export const div = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n)
export const cmp = (a: Q, b: Q) => a.n * b.d - b.n * a.d
export const eq = (a: Q, b: Q) => cmp(a, b) === 0
export const max = (...xs: Q[]) => xs.reduce((m, x) => (cmp(x, m) > 0 ? x : m))
export const sum = (xs: Q[]) => xs.reduce(add, ZERO)
export const show = (a: Q) => (a.d === 1 ? String(a.n) : `${a.n}/${a.d}`)
