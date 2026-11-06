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
}

export interface Union {
  id: string
  /** Always [male, female]. */
  partners: [string, string]
  status: 'married' | 'divorced'
  /** Spouse order per partner: 1 = first spouse, 2 = second… */
  order: Record<string, number>
  children: string[]
}

export interface TreeDoc {
  people: Record<string, Person>
  unions: Record<string, Union>
  meId: string
}
