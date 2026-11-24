/** 1250000 → "1.250.000": a dot every three digits, no currency. */
export function formatNumber(n: number): string {
  const sign = n < 0 ? '-' : ''
  return sign + String(Math.trunc(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

export interface Ratio {
  n: number
  d: number
}

/**
 * Splits a whole-number total by shares (fractions of the total), rounding each
 * part down to a whole number. `remainder` is what rounding left over, so
 * parts + remainder always equals the total exactly.
 */
export function splitAmount(total: number, shares: Ratio[]): { parts: number[]; remainder: number } {
  // BigInt: a 15-digit total times a numerator goes past what a float holds exactly.
  const parts = shares.map((s) => Number((BigInt(total) * BigInt(s.n)) / BigInt(s.d)))
  return { parts, remainder: total - parts.reduce((a, b) => a + b, 0) }
}

/**
 * What reaches the heirs, in the order the estate is settled: funeral costs (tajhiz),
 * then debts (dayn), then the bequest (wasiyyah), capped at ⅓ of what's left after
 * debts (rounded down). Amounts are whole numbers.
 */
export function settleEstate(total: number, funeral: number, debts: number, bequest: number) {
  const afterDebts = Math.max(0, total - funeral - debts)
  const maxBequest = Math.floor(afterDebts / 3)
  const given = Math.min(bequest, maxBequest)
  return {
    /** Costs and debts that the estate can't cover. */
    shortfall: Math.max(0, funeral + debts - total),
    bequest: given,
    /** The bequest asked for more than ⅓ (valid beyond that only if the heirs agree). */
    capped: bequest > maxBequest,
    toHeirs: afterDebts - given,
  }
}
