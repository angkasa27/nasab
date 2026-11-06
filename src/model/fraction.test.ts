import { describe, expect, it } from 'vitest'
import { add, cmp, div, lcm, max, mul, q, show, sub, sum } from './fraction'

describe('fractions', () => {
  it('reduce and keep the sign on the numerator', () => {
    expect(q(2, 4)).toEqual({ n: 1, d: 2 })
    expect(q(3, -6)).toEqual({ n: -1, d: 2 })
    expect(show(q(6, 3))).toBe('2')
  })

  it('do exact arithmetic', () => {
    expect(show(add(q(1, 2), q(1, 3)))).toBe('5/6')
    expect(show(sub(q(1, 2), q(1, 3)))).toBe('1/6')
    expect(show(mul(q(2, 3), q(3, 4)))).toBe('1/2')
    expect(show(div(q(1, 6), q(1, 3)))).toBe('1/2')
    expect(show(sum([q(1, 2), q(1, 4), q(1, 4)]))).toBe('1')
  })

  it('compare', () => {
    expect(cmp(q(1, 3), q(1, 4))).toBeGreaterThan(0)
    expect(show(max(q(1, 6), q(1, 4), q(1, 5)))).toBe('1/4')
    expect(lcm(4, 6)).toBe(12)
  })

  it('reject a zero denominator', () => {
    expect(() => q(1, 0)).toThrow()
  })
})
