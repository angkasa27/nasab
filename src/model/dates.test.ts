import { describe, expect, it } from 'vitest'
import { checkLifeOrder, compareDates, isDateShape, parseDate } from './dates'

const now = new Date(2026, 10, 6) // 6 Nov 2026
const err = (r: ReturnType<typeof parseDate>) => ('error' in r ? r.error : null)

describe('parseDate', () => {
  it('accepts empty, year, year+month and full dates', () => {
    expect(parseDate('', '', '', now)).toEqual({ date: null })
    expect(parseDate('1950', '', '', now)).toEqual({ date: { year: 1950 } })
    expect(parseDate('1950', '3', '', now)).toEqual({ date: { year: 1950, month: 3 } })
    expect(parseDate(' 570 ', '04', '20', now)).toEqual({ date: { year: 570, month: 4, day: 20 } })
  })

  it('rejects out-of-range and non-numeric parts', () => {
    expect(err(parseDate('0', '', '', now))).toBe('dateError.year')
    expect(err(parseDate('-5', '', '', now))).toBe('dateError.year')
    expect(err(parseDate('19x0', '', '', now))).toBe('dateError.year')
    expect(err(parseDate('1950', '13', '', now))).toBe('dateError.month')
    expect(err(parseDate('1950', '0', '', now))).toBe('dateError.month')
    expect(err(parseDate('1950', '4', '31', now))).toBe('dateError.day')
    expect(err(parseDate('1950', '4', '0', now))).toBe('dateError.day')
  })

  it('knows leap years', () => {
    expect(err(parseDate('2024', '2', '29', now))).toBeNull()
    expect(err(parseDate('2023', '2', '29', now))).toBe('dateError.day')
    expect(err(parseDate('1900', '2', '29', now))).toBe('dateError.day')
    expect(err(parseDate('2000', '2', '29', now))).toBeNull()
  })

  it('needs the bigger parts first', () => {
    expect(err(parseDate('', '3', '', now))).toBe('dateError.yearRequired')
    expect(err(parseDate('1950', '', '12', now))).toBe('dateError.dayNeedsMonth')
  })

  it('rejects the future', () => {
    expect(err(parseDate('2027', '', '', now))).toBe('dateError.year')
    expect(err(parseDate('2026', '12', '', now))).toBe('dateError.future')
    expect(err(parseDate('2026', '11', '7', now))).toBe('dateError.future')
    expect(err(parseDate('2026', '11', '6', now))).toBeNull()
  })
})

describe('compareDates and checkLifeOrder', () => {
  it('compares only the parts both dates have', () => {
    expect(compareDates({ year: 1950 }, { year: 1950, month: 5 })).toBe(0)
    expect(compareDates({ year: 1950, month: 4 }, { year: 1950, month: 5 })).toBeLessThan(0)
    expect(compareDates({ year: 1950, month: 5, day: 2 }, { year: 1950, month: 5, day: 1 })).toBeGreaterThan(0)
  })

  it('flags death before birth from either side', () => {
    expect(checkLifeOrder('death', { year: 1940 }, { year: 1950 })?.error).toBe('dateError.diedBeforeBorn')
    expect(checkLifeOrder('birth', { year: 1960 }, { year: 1950 })?.error).toBe('dateError.bornAfterDied')
    expect(checkLifeOrder('death', { year: 1950 }, { year: 1950 })).toBeNull()
    expect(checkLifeOrder('birth', { year: 1950 }, null)).toBeNull()
  })
})

describe('isDateShape', () => {
  it('accepts stored dates and rejects bad types and ranges', () => {
    for (const ok of [null, { year: 570 }, { year: 1950, month: 2, day: 31 }]) expect(isDateShape(ok)).toBe(true)
    for (const bad of [{ year: -5 }, { year: 1.5 }, { year: '1950' }, { year: 1950, month: 13 }, { year: 1950, day: 3 }, 'x'])
      expect(isDateShape(bad)).toBe(false)
  })
})
