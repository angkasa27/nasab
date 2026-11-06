import type { PartialDate } from './types'

/** Every error key this module returns, so the translation test can check them. */
export const DATE_ERRORS = ['yearRequired', 'year', 'month', 'dayNeedsMonth', 'day', 'future', 'diedBeforeBorn', 'bornAfterDied'] as const
export type DateError = { error: `dateError.${(typeof DATE_ERRORS)[number]}`; params?: Record<string, unknown> }

const leap = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
export const daysIn = (year: number, month: number) => [31, leap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]

/** Orders two partial dates; parts missing on either side count as "can't tell" (0). */
export function compareDates(a: PartialDate, b: PartialDate): number {
  if (a.year !== b.year) return a.year - b.year
  if (a.month === undefined || b.month === undefined || a.month === b.month) {
    if (a.month === undefined || b.month === undefined || a.day === undefined || b.day === undefined) return 0
    return a.day - b.day
  }
  return a.month - b.month
}

const today = (now: Date): PartialDate => ({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() })

/**
 * Parses what was typed in a year / month / day field. All empty means "no date".
 * Returns the date, or an i18n error key explaining what to fix.
 */
export function parseDate(y: string, m: string, d: string, now = new Date()): { date: PartialDate | null } | DateError {
  const [ys, ms, ds] = [y.trim(), m.trim(), d.trim()]
  if (!ys && !ms && !ds) return { date: null }
  const int = (s: string) => (/^\d+$/.test(s) ? Number(s) : NaN)
  const max = now.getFullYear()
  if (!ys) return { error: 'dateError.yearRequired' }
  const year = int(ys)
  if (!(year >= 1 && year <= max)) return { error: 'dateError.year', params: { max } }
  if (ds && !ms) return { error: 'dateError.dayNeedsMonth' }
  const date: PartialDate = { year }
  if (ms) {
    const month = int(ms)
    if (!(month >= 1 && month <= 12)) return { error: 'dateError.month' }
    date.month = month
    if (ds) {
      const day = int(ds)
      const days = daysIn(year, month)
      if (!(day >= 1 && day <= days)) return { error: 'dateError.day', params: { max: days } }
      date.day = day
    }
  }
  if (compareDates(date, today(now)) > 0) return { error: 'dateError.future' }
  return { date }
}

/** Birth must not come after death. Checks the date being saved against the other one. */
export function checkLifeOrder(field: 'birth' | 'death', date: PartialDate | null, other: PartialDate | null): DateError | null {
  if (!date || !other) return null
  const [birth, death] = field === 'birth' ? [date, other] : [other, date]
  if (compareDates(death, birth) >= 0) return null
  return { error: field === 'birth' ? 'dateError.bornAfterDied' : 'dateError.diedBeforeBorn' }
}

/** Loose shape check for imported/stored dates: right types and ranges, not calendar-exact. */
export const isDateShape = (d: unknown): boolean => {
  if (d === null) return true
  const v = d as PartialDate
  const int = (n: unknown, lo: number, hi: number) => Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi
  return (
    typeof v === 'object' &&
    int(v.year, 1, 9999) &&
    (v.month === undefined || int(v.month, 1, 12)) &&
    (v.day === undefined || (v.month !== undefined && int(v.day, 1, 31)))
  )
}
