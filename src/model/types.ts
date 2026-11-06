export type Gender = 'male' | 'female'

export interface PartialDate {
  year: number
  month?: number
  day?: number
}

export interface Person {
  id: string
  name: string | null
  gender: Gender
  birth: PartialDate | null
  death: PartialDate | null
  deceased: boolean
  /** Position among the parents' children. Fractional so inserts fit between. */
  birthOrder: number
  /** Twins, triplets or more share a group id and the same birthOrder. */
  multipleBirthGroup: string | null
  /** For faraid: a non-Muslim heir doesn't inherit. */
  muslim: boolean
}

export interface Union {
  id: string
  /** Always [male, female]. */
  partners: [string, string]
  status: 'married' | 'divorced'
  /** Dukhul (ba'da dukhul). Matters for mahram rules, e.g. a stepdaughter. Implied by children. */
  consummated: boolean
  /** Spouse order per partner: 1 = first spouse, 2 = second… */
  order: Record<string, number>
  children: string[]
}

export interface TreeDoc {
  people: Record<string, Person>
  unions: Record<string, Union>
  rootId: string
}
