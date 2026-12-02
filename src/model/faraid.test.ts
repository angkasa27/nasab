import { describe, expect, it } from 'vitest'
import * as ops from './ops'
import { add, show, sum } from './fraction'
import { waris, type Answers, type Madhhab } from './faraid'
import { build } from './fixtures'

type B = ReturnType<typeof build>

/** Every result must account for the whole estate: shares + baitul mal = 1. */
function checked(b: B, answers?: Answers, madhhab?: Madhhab) {
  const r = waris(b.doc, b.ids.me, answers, madhhab)
  if (!r.error) expect(show(add(sum(r.heirs.map((h) => h.share)), r.baitulMal))).toBe('1')
  return r
}

/** Shares by name, e.g. { Husband: '1/4', Daughter: '1/2' }; only heirs with a share. */
function shares(b: B, answers?: Answers, madhhab?: Madhhab) {
  const r = checked(b, answers, madhhab)
  return Object.fromEntries(r.heirs.filter((h) => h.share.n).map((h) => [b.doc.people[h.id].name, show(h.share)]))
}
const result = (b: B, answers?: Answers, madhhab?: Madhhab) => checked(b, answers, madhhab)
const dead = (b: B, key: string) => b.do(null, (d) => ops.editPerson(d, b.ids[key], { deceased: true }))
/** Gives the deceased's parents names so they count as real people (Unknown placeholders are skipped). */
const realParents = (b: B, father: boolean, mother: boolean) => {
  if (father) b.do('Father', (d) => ops.addParent(d, b.ids.me, 'male'))
  if (mother) b.do('Mother', (d) => ops.addParent(d, b.ids.me, 'female'))
}

describe('fixed shares and residue', () => {
  it('husband + daughter + full brother → ¼, ½, residue ¼', () => {
    const b = build('Deceased', 'female')
    b.do('Husband', (d) => ops.addSpouse(d, b.ids.me))
      .do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female'))
      .do('Brother', (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
    expect(shares(b)).toEqual({ Husband: '1/4', Daughter: '1/2', Brother: '1/4' })
  })

  it('wife + son + daughter → ⅛, rest 2:1', () => {
    const b = build('Deceased', 'male')
    b.do('Wife', (d) => ops.addSpouse(d, b.ids.me))
      .do('Son', (d) => ops.addChild(d, b.ids.me, 'male'))
      .do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female'))
    expect(shares(b)).toEqual({ Wife: '1/8', Son: '7/12', Daughter: '7/24' })
  })

  it('mother + father → ⅓ and the residue', () => {
    const b = build('Deceased', 'male')
    realParents(b, true, true)
    expect(shares(b)).toEqual({ Mother: '1/3', Father: '2/3' })
  })

  it('umariyyatain: husband + mother + father → ½, ⅙, ⅓', () => {
    const b = build('Deceased', 'female')
    b.do('Husband', (d) => ops.addSpouse(d, b.ids.me))
    realParents(b, true, true)
    expect(shares(b)).toEqual({ Husband: '1/2', Mother: '1/6', Father: '1/3' })
    expect(result(b).steps.notes).toContain('umariyyatain')
  })

  it("'awl: husband + 2 full sisters → 3/7, 2/7, 2/7 (base 6 raised to 7)", () => {
    const b = build('Deceased', 'female')
    b.do('Husband', (d) => ops.addSpouse(d, b.ids.me))
      .do('Sister1', (d) => ops.addSibling(d, b.ids.me, 'female', 'older'))
      .do('Sister2', (d) => ops.addSibling(d, b.ids.me, 'female', 'younger'))
    expect(shares(b)).toEqual({ Husband: '3/7', Sister1: '2/7', Sister2: '2/7' })
    expect(result(b).steps).toMatchObject({ base: 6, awlTo: 7 })
  })

  it('radd: mother + daughter → ¼, ¾', () => {
    const b = build('Deceased', 'male')
    realParents(b, false, true)
    b.do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female'))
    // The daughter's Unknown other parent is a placeholder → skipped.
    expect(shares(b)).toEqual({ Mother: '1/4', Daughter: '3/4' })
    expect(result(b).steps.notes).toContain('radd')
  })

  it('no radd to the spouse: wife + daughter → ⅛, ⅞', () => {
    const b = build('Deceased', 'male')
    b.do('Wife', (d) => ops.addSpouse(d, b.ids.me)).do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female'))
    expect(shares(b)).toEqual({ Wife: '1/8', Daughter: '7/8' })
  })

  it("takmilah: daughter ½ + son's daughter ⅙ + brother residue ⅓", () => {
    const b = build('Deceased', 'male')
    b.do('Wife', (d) => ops.addSpouse(d, b.ids.me))
    b.do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female'))
      .do('Son', (d) => ops.addChild(d, b.ids.me, 'male'))
      .do('SonsDaughter', (d) => ops.addChild(d, b.ids.Son, 'female'))
      .do('Brother', (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
    dead(b, 'Son')
    expect(shares(b)).toEqual({ Wife: '1/8', Daughter: '1/2', SonsDaughter: '1/6', Brother: '5/24' })
  })

  it('true grandmothers share ⅙', () => {
    const b = build('Deceased', 'male')
    realParents(b, true, true)
    b.do('FathersMother', (d) => ops.addParent(d, b.ids.Father, 'female'))
      .do('MothersMother', (d) => ops.addParent(d, b.ids.Mother, 'female'))
      .do('Son', (d) => ops.addChild(d, b.ids.me, 'male'))
    dead(b, 'Father')
    dead(b, 'Mother')
    expect(shares(b)).toEqual({ FathersMother: '1/12', MothersMother: '1/12', Son: '5/6' })
  })
})

describe('blocking (hajb)', () => {
  it('a son blocks brothers', () => {
    const b = build('Deceased', 'male')
    b.do('Son', (d) => ops.addChild(d, b.ids.me, 'male')).do('Brother', (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
    expect(shares(b)).toEqual({ Son: '1' })
    expect(result(b).blocked.find((x) => x.id === b.ids.Brother)).toMatchObject({ reason: 'blocked', by: b.ids.Son })
  })

  it('the father blocks the grandfather and brothers', () => {
    const b = build('Deceased', 'male')
    realParents(b, true, false)
    b.do('Grandfather', (d) => ops.addParent(d, b.ids.Father, 'male')).do('Brother', (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
    expect(shares(b)).toEqual({ Father: '1' })
    const by = Object.fromEntries(result(b).blocked.map((x) => [b.doc.people[x.id].name, x.by && b.doc.people[x.by].name]))
    expect(by).toMatchObject({ Grandfather: 'Father', Brother: 'Father' })
  })

  it('a non-Muslim heir does not inherit', () => {
    const b = build('Deceased', 'male')
    b.do('Son', (d) => ops.addChild(d, b.ids.me, 'male')).do('Brother', (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
    b.do(null, (d) => ops.editPerson(d, b.ids.Son, { muslim: false }))
    expect(shares(b)).toEqual({ Brother: '1' })
    expect(result(b).blocked.find((x) => x.id === b.ids.Son)?.reason).toBe('not-muslim')
  })

  it('faraid does not apply when the deceased is not Muslim', () => {
    const b = build('Deceased', 'male')
    b.do(null, (d) => ops.editPerson(d, b.ids.me, { muslim: false }))
    expect(result(b).error).toBe('deceased-not-muslim')
  })
})

describe('special cases', () => {
  it('musyarakah: full brother shares the maternal siblings’ ⅓', () => {
    const b = build('Deceased', 'female')
    b.do('Husband', (d) => ops.addSpouse(d, b.ids.me))
    realParents(b, false, true)
    b.do('MothersOtherHusband', (d) => ops.addSpouse(d, b.ids.Mother))
    const u = b.union('Mother', 'MothersOtherHusband').id
    b.do('MaternalBrother1', (d) => ops.addChild(d, b.ids.Mother, 'male', u))
      .do('MaternalBrother2', (d) => ops.addChild(d, b.ids.Mother, 'male', u))
      .do('FullBrother', (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
    dead(b, 'MothersOtherHusband')
    expect(shares(b)).toEqual({ Husband: '1/2', Mother: '1/6', MaternalBrother1: '1/9', MaternalBrother2: '1/9', FullBrother: '1/9' })
    expect(result(b).steps.notes).toContain('musyarakah')
  })

  function withGrandfather(sex: 'male' | 'female' = 'male') {
    const b = build('Deceased', sex)
    realParents(b, true, false)
    b.do('Grandfather', (d) => ops.addParent(d, b.ids.Father, 'male'))
    dead(b, 'Father')
    return b
  }

  it('grandfather + brother: muqasamah ½ each', () => {
    const b = withGrandfather()
    b.do('Brother', (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
    expect(shares(b)).toEqual({ Grandfather: '1/2', Brother: '1/2' })
  })

  it('grandfather + 3 brothers: ⅓ is better than muqasamah', () => {
    const b = withGrandfather()
    for (const n of ['B1', 'B2', 'B3']) b.do(n, (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
    expect(shares(b)).toEqual({ Grandfather: '1/3', B1: '2/9', B2: '2/9', B3: '2/9' })
  })

  it('grandfather + daughter + brother: muqasamah of the residue (¼) is best', () => {
    const b = withGrandfather()
    b.do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female')).do('Brother', (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
    expect(shares(b)).toEqual({ Daughter: '1/2', Grandfather: '1/4', Brother: '1/4' })
  })

  it("mu'addah: the paternal brother is counted, then gives way to the full brother", () => {
    const b = withGrandfather()
    b.do('FullBrother', (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
      .do('FathersOtherWife', (d) => ops.addSpouse(d, b.ids.Father))
    b.do('PaternalBrother', (d) => ops.addChild(d, b.ids.Father, 'male', b.union('Father', 'FathersOtherWife').id))
    dead(b, 'FathersOtherWife')
    expect(shares(b)).toEqual({ Grandfather: '1/3', FullBrother: '2/3' })
    expect(result(b).steps.notes).toContain('muadah')
  })

  it('akdariyyah: husband 9/27, mother 6/27, grandfather 8/27, sister 4/27', () => {
    const b = build('Deceased', 'female')
    b.do('Husband', (d) => ops.addSpouse(d, b.ids.me))
    realParents(b, true, true)
    b.do('Grandfather', (d) => ops.addParent(d, b.ids.Father, 'male')).do('Sister', (d) => ops.addSibling(d, b.ids.me, 'female', 'older'))
    dead(b, 'Father')
    expect(shares(b)).toEqual({ Husband: '1/3', Mother: '2/9', Grandfather: '8/27', Sister: '4/27' })
    expect(result(b).steps.notes).toContain('akdariyyah')
  })
})

describe('who was alive at the death', () => {
  it('asks only when dates can’t tell, and "unknown" counts as died together', () => {
    const b = build('Deceased', 'male')
    realParents(b, true, true)
    dead(b, 'me')
    dead(b, 'Father') // no dates: unclear who died first
    expect(result(b).questions).toEqual([b.ids.Father])
    expect(shares(b, { [b.ids.Father]: 'unknown' })).toEqual({ Mother: '1' }) // ⅓ + radd
    expect(shares(b, { [b.ids.Father]: 'after' })).toEqual({ Mother: '1/3', Father: '2/3' })
    // With dates, no question.
    b.do(null, (d) => ops.editPerson(d, b.ids.me, { death: { year: 2000 } }))
    b.do(null, (d) => ops.editPerson(d, b.ids.Father, { death: { year: 2005 } }))
    expect(result(b).questions).toEqual([])
    expect(shares(b)).toEqual({ Mother: '1/3', Father: '2/3' })
  })

  it('does not ask about relatives who could not inherit anyway', () => {
    const b = build('Deceased', 'male')
    b.do('Son', (d) => ops.addChild(d, b.ids.me, 'male')).do('Brother', (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
    dead(b, 'me')
    dead(b, 'Brother') // blocked by the son either way
    expect(result(b).questions).toEqual([])
  })

  it('lists an Unknown placeholder only if they would inherit', () => {
    const b = build('Deceased', 'male')
    b.do('Brother', (d) => ops.addSibling(d, b.ids.me, 'male', 'older')) // creates Unknown father and mother
    const r = result(b)
    const unknownFather = ops.parentUnion(b.doc, b.ids.me)!.partners[0]
    expect(r.skipped).toContain(unknownFather) // a father would take everything
    b.do('Son', (d) => ops.addChild(d, b.ids.me, 'male'))
    expect(result(b).skipped).toContain(unknownFather) // still inherits ⅙ alongside a son
  })
})

describe('dzawil arham and baitul mal', () => {
  it("only a daughter's son → he takes everything", () => {
    const b = build('Deceased', 'male')
    b.do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female')).do('DaughtersSon', (d) => ops.addChild(d, b.ids.Daughter, 'male'))
    dead(b, 'Daughter')
    expect(shares(b)).toEqual({ DaughtersSon: '1' })
    expect(result(b).steps.notes).toContain('arham')
  })

  it("wife + sister's son → wife ¼, the rest through the sister", () => {
    const b = build('Deceased', 'male')
    b.do('Wife', (d) => ops.addSpouse(d, b.ids.me))
      .do('Sister', (d) => ops.addSibling(d, b.ids.me, 'female', 'older'))
      .do('SistersSon', (d) => ops.addChild(d, b.ids.Sister, 'male'))
    dead(b, 'Sister')
    expect(shares(b)).toEqual({ Wife: '1/4', SistersSon: '3/4' })
  })

  it("a son and a daughter's son → the son inherits; the daughter's son is listed as not an heir", () => {
    const b = build('Deceased', 'male')
    b.do('Son', (d) => ops.addChild(d, b.ids.me, 'male'))
      .do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female'))
      .do('DaughtersSon', (d) => ops.addChild(d, b.ids.Daughter, 'male'))
    dead(b, 'Daughter')
    expect(shares(b)).toEqual({ Son: '1' })
    expect(result(b).blocked).toContainEqual({ id: b.ids.DaughtersSon, role: 'arham', reason: 'arham' })
  })

  it('nobody at all → baitul mal', () => {
    const b = build('Deceased', 'male')
    const r = result(b)
    expect(r.heirs).toEqual([])
    expect(show(r.baitulMal)).toBe('1')
  })
})

describe('prophets', () => {
  it('leave no inheritance', async () => {
    const { leavesNoInheritance } = await import('./faraid')
    expect(leavesNoInheritance('Muhammad ﷺ')).toBe(true)
    expect(leavesNoInheritance('Muhammad Budi')).toBe(false)
    expect(leavesNoInheritance(null)).toBe(false)
  })
})

describe('KHI (Kompilasi Hukum Islam)', () => {
  const khi = (b: B) => shares(b, undefined, 'khi')

  it('Art. 193: radd also goes to the spouse — wife + daughter → ⅕, ⅘ (Syafi\'i: ⅛, ⅞)', () => {
    const b = build('Deceased', 'male')
    b.do('Wife', (d) => ops.addSpouse(d, b.ids.me)).do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female'))
    expect(shares(b)).toEqual({ Wife: '1/8', Daughter: '7/8' })
    expect(khi(b)).toEqual({ Wife: '1/5', Daughter: '4/5' })
    expect(result(b, undefined, 'khi').steps.notes).toContain('raddSpouse')
    expect(result(b, undefined, 'khi').steps.notes).not.toContain('radd') // no contradicting "not to the spouse" note
  })

  it('MA 86 K/AG/1994: a daughter blocks the sister (Syafi\'i: the sister takes the residue)', () => {
    const b = build('Deceased', 'male')
    b.do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female')).do('Sister', (d) => ops.addSibling(d, b.ids.me, 'female', 'older'))
    expect(shares(b)).toEqual({ Daughter: '1/2', Sister: '1/2' })
    expect(khi(b)).toEqual({ Daughter: '1' })
    const r = result(b, undefined, 'khi')
    expect(r.blocked.find((x) => x.id === b.ids.Sister)?.by).toBe(b.ids.Daughter)
    expect(r.steps.notes).toContain('childBlocksSiblings')
  })

  it('MA 86 K/AG/1994: a daughter also blocks the uncle', () => {
    const b = build('Deceased', 'male')
    realParents(b, true, false)
    b.do('Uncle', (d) => ops.addSibling(d, b.ids.Father, 'male', 'older')).do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female'))
    dead(b, 'Father')
    expect(shares(b)).toEqual({ Daughter: '1/2', Uncle: '1/2' })
    expect(khi(b)).toEqual({ Daughter: '1' })
  })

  it("Art. 185: a daughter's son stands in for his mother who died first (Syafi'i: blocked)", () => {
    const b = build('Deceased', 'male')
    b.do('Son', (d) => ops.addChild(d, b.ids.me, 'male'))
      .do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female'))
      .do('DaughtersSon', (d) => ops.addChild(d, b.ids.Daughter, 'male'))
    dead(b, 'Daughter')
    expect(shares(b)).toEqual({ Son: '1' })
    expect(khi(b)).toEqual({ Son: '2/3', DaughtersSon: '1/3' })
    expect(result(b, undefined, 'khi').heirs.find((h) => h.id === b.ids.DaughtersSon)?.basis).toBe('pengganti')
  })

  it('Art. 185: a non-Muslim child who died first is not replaced by their children', () => {
    const b = build('Deceased', 'male')
    b.do('Son', (d) => ops.addChild(d, b.ids.me, 'male'))
      .do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female'))
      .do('DaughtersSon', (d) => ops.addChild(d, b.ids.Daughter, 'male'))
      .do(null, (d) => ops.editPerson(d, b.ids.Daughter, { deceased: true, muslim: false }))
    expect(khi(b)).toEqual({ Son: '1' })
  })

  it('Art. 185(2): a substitute gets no more than the living child with the largest share', () => {
    const b = build('Deceased', 'male')
    b.do('Son', (d) => ops.addChild(d, b.ids.me, 'male'))
      .do('Daughter', (d) => ops.addChild(d, b.ids.me, 'female'))
      .do('SonsDaughter', (d) => ops.addChild(d, b.ids.Son, 'female'))
    dead(b, 'Son')
    // The son would take ⅔ against the daughter's ⅓; his daughter is capped at ⅓ and the excess goes to the daughter.
    expect(khi(b)).toEqual({ Daughter: '2/3', SonsDaughter: '1/3' })
    expect(result(b, undefined, 'khi').steps.notes).toContain('penggantiCap')
  })

  it('Art. 177 with SEMA 2/1994: the father without children matches Syafi\'i', () => {
    const b = build('Deceased', 'male')
    realParents(b, true, true)
    expect(khi(b)).toEqual(shares(b))
    const h = build('Deceased', 'female')
    h.do('Husband', (d) => ops.addSpouse(d, h.ids.me))
    realParents(h, true, true)
    expect(khi(h)).toEqual({ Husband: '1/2', Mother: '1/6', Father: '1/3' })
  })

  it('anything KHI does not regulate follows Syafi\'i (grandfather with a brother)', () => {
    const b = build('Deceased', 'male')
    realParents(b, true, false)
    b.do('Grandfather', (d) => ops.addParent(d, b.ids.Father, 'male')).do('Brother', (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
    dead(b, 'Father')
    expect(khi(b)).toEqual({ Grandfather: '1/2', Brother: '1/2' })
  })
})

describe('related parents', () => {
  it('a great-grandmother reached through both parents counts once', () => {
    // Father's mother and mother's mother are sisters, so their mother (GreatGranny) is on both
    // sides. With FathersFathersMother at the same level, the two share ⅙, then radd: ½ each.
    const b = build('Deceased', 'male')
    const { ids } = b
    b.do('Father', (d) => ops.addParent(d, ids.me, 'male'))
      .do('FathersMother', (d) => ops.addParent(d, ids.Father, 'female'))
      .do('FathersFather', (d) => ops.addParent(d, ids.Father, 'male'))
      .do('FathersFathersMother', (d) => ops.addParent(d, ids.FathersFather, 'female'))
      .do('GreatGranny', (d) => ops.addParent(d, ids.FathersMother, 'female'))
      .do('MothersMother', (d) => ops.addSibling(d, ids.FathersMother, 'female', 'younger'))
      .do('Mother', (d) => ops.addChild(d, ids.MothersMother, 'female'))
      .do(null, (d) => {
        // Move the deceased under Father + Mother.
        const r = ops.linkSpouse(d, ids.Father, ids.Mother)
        if ('error' in r) return r
        const doc = r.doc
        const u = ops.unionsOf(doc, ids.Father).find((x) => x.partners.includes(ids.Mother))!
        for (const x of Object.values(doc.unions)) x.children = x.children.filter((c) => c !== ids.me)
        u.children.push(ids.me)
        return { doc }
      })
    for (const p of Object.values(b.doc.people)) {
      p.name ??= 'Placeholder'
      if (![ids.me, ids.GreatGranny, ids.FathersFathersMother].includes(p.id)) p.deceased = true
    }
    expect(shares(b)).toEqual({ GreatGranny: '1/2', FathersFathersMother: '1/2' })
  })
})
