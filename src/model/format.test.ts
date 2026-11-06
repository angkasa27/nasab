import { describe, expect, it } from 'vitest'
import { formatNumber, splitAmount } from './format'

describe('formatNumber', () => {
  it('puts a dot every three digits', () => {
    expect(formatNumber(0)).toBe('0')
    expect(formatNumber(999)).toBe('999')
    expect(formatNumber(1000)).toBe('1.000')
    expect(formatNumber(1250000)).toBe('1.250.000')
    expect(formatNumber(-1234567)).toBe('-1.234.567')
  })
})

describe('splitAmount', () => {
  it('rounds down to whole numbers and reports the remainder', () => {
    const third = { n: 1, d: 3 }
    expect(splitAmount(1_000_000, [third, third, third])).toEqual({ parts: [333_333, 333_333, 333_333], remainder: 1 })
  })

  it('splits exactly when it can', () => {
    expect(splitAmount(800, [{ n: 1, d: 8 }, { n: 7, d: 8 }])).toEqual({ parts: [100, 700], remainder: 0 })
  })
})
