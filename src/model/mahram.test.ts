import { describe, expect, it } from 'vitest'
import * as ops from './ops'
import { mahram } from './mahram'
import { build } from './fixtures'

/** A man with a wide family, built through the real add actions. */
function manFamily() {
  const b = build('Me', 'male')
  const { ids } = b
  b.do('father', (d) => ops.addParent(d, ids.me, 'male'))
    .do('mother', (d) => ops.addParent(d, ids.me, 'female'))
    .do('sister', (d) => ops.addSibling(d, ids.me, 'female', 'younger'))
    .do('bigBro', (d) => ops.addSibling(d, ids.me, 'male', 'older'))
    .do('bigBroWife', (d) => ops.addSpouse(d, ids.bigBro))
    .do('niece', (d) => ops.addChild(d, ids.bigBro, 'female'))
    .do('grandNiece', (d) => ops.addChild(d, ids.niece, 'female'))
    .do('paternalAunt', (d) => ops.addSibling(d, ids.father, 'female', 'younger'))
    .do('uncle', (d) => ops.addSibling(d, ids.father, 'male', 'older'))
    .do('cousin', (d) => ops.addChild(d, ids.uncle, 'female'))
    .do('maternalAunt', (d) => ops.addSibling(d, ids.mother, 'female', 'older'))
    .do('grandfather', (d) => ops.addParent(d, ids.father, 'male'))
    .do('greatAunt', (d) => ops.addSibling(d, ids.grandfather, 'female', 'younger'))
    .do('stepmother', (d) => ops.addSpouse(d, ids.father))
  b.do('halfSister', (d) => ops.addChild(d, ids.father, 'female', b.union('father', 'stepmother').id))
    .do('wife', (d) => ops.addSpouse(d, ids.me))
    .do('motherInLaw', (d) => ops.addParent(d, ids.wife, 'female'))
    .do('wifeSister', (d) => ops.addSibling(d, ids.wife, 'female', 'younger'))
    .do('wifeExHusband', (d) => ops.addSpouse(d, ids.wife))
  b.do('stepdaughter', (d) => ops.addChild(d, ids.wife, 'female', b.union('wife', 'wifeExHusband').id))
    .do('son', (d) => ops.addChild(d, ids.me, 'male', b.union('me', 'wife').id))
    .do('daughterInLaw', (d) => ops.addSpouse(d, ids.son))
  return b
}

const status = (b: ReturnType<typeof build>, viewer: string, target: string) => mahram(b.doc, b.ids[viewer])[b.ids[target]]

describe('mahram from a man', () => {
  it('blood relatives (nasab)', () => {
    const b = manFamily()
    for (const who of ['mother', 'sister', 'halfSister', 'paternalAunt', 'maternalAunt', 'greatAunt', 'niece', 'grandNiece'])
      expect(status(b, 'me', who), who).toEqual({ status: 'mahram', basis: 'nasab' })
  })

  it('not mahram: cousin and brother’s wife', () => {
    const b = manFamily()
    expect(status(b, 'me', 'cousin').status).toBe('non-mahram')
    expect(status(b, 'me', 'bigBroWife').status).toBe('non-mahram')
  })

  it('through marriage (musaharah)', () => {
    const b = manFamily()
    for (const who of ['motherInLaw', 'stepmother', 'daughterInLaw', 'stepdaughter'])
      expect(status(b, 'me', who), who).toEqual({ status: 'mahram', basis: 'musaharah' })
  })

  it('the current wife gets no badge', () => {
    const b = manFamily()
    expect(status(b, 'me', 'wife')).toBeUndefined()
  })

  it('stepdaughter is mahram only after dukhul', () => {
    const b = manFamily()
    // Make a second marriage without children, to a woman who has a daughter.
    b.do('wife2', (d) => ops.addSpouse(d, b.ids.me))
      .do('wife2Ex', (d) => ops.addSpouse(d, b.ids.wife2))
    b.do('step2', (d) => ops.addChild(d, b.ids.wife2, 'female', b.union('wife2', 'wife2Ex').id))
    expect(status(b, 'me', 'step2').status).toBe('mahram')
    b.do(null, (d) => ops.editUnion(d, b.union('me', 'wife2').id, { consummated: false }))
    expect(status(b, 'me', 'step2').status).toBe('non-mahram')
  })

  it('wife’s sister: can’t marry now, until the marriage ends', () => {
    const b = manFamily()
    expect(status(b, 'me', 'wifeSister')).toEqual({ status: 'cannot-marry-now', basis: 'jam' })
    const divorced = ops.editUnion(b.doc, b.union('me', 'wife').id, { status: 'divorced' })
    if ('error' in divorced) throw new Error()
    expect(mahram(divorced.doc, b.ids.me)[b.ids.wifeSister].status).toBe('non-mahram')
    b.do(null, (d) => ops.editPerson(d, b.ids.wife, { deceased: true }))
    expect(status(b, 'me', 'wifeSister').status).toBe('non-mahram')
  })

  it('mother-in-law stays mahram after divorce', () => {
    const b = manFamily()
    b.do(null, (d) => ops.editUnion(d, b.union('me', 'wife').id, { status: 'divorced' }))
    expect(status(b, 'me', 'motherInLaw').status).toBe('mahram')
    expect(status(b, 'me', 'wife').status).toBe('non-mahram') // an ex-wife is not mahram
  })

  it('wife’s aunt and niece: can’t marry now', () => {
    const b = manFamily()
    b.do('wifeFather', (d) => ops.addParent(d, b.ids.wife, 'male'))
      .do('wifeAunt', (d) => ops.addSibling(d, b.ids.wifeFather, 'female', 'younger'))
      .do('wifeBrother', (d) => ops.addSibling(d, b.ids.wife, 'male', 'older'))
      .do('wifeNiece', (d) => ops.addChild(d, b.ids.wifeBrother, 'female'))
    expect(status(b, 'me', 'wifeAunt').status).toBe('cannot-marry-now')
    expect(status(b, 'me', 'wifeNiece').status).toBe('cannot-marry-now')
  })

  it('same-gender relatives get no badge', () => {
    const b = manFamily()
    expect(status(b, 'me', 'father')).toBeUndefined()
    expect(status(b, 'me', 'bigBro')).toBeUndefined()
  })
})

describe('mahram from a woman', () => {
  function womanFamily() {
    const b = build('Siti', 'female')
    const { ids } = b
    b.do('father', (d) => ops.addParent(d, ids.me, 'male'))
      .do('mother', (d) => ops.addParent(d, ids.me, 'female'))
      .do('brother', (d) => ops.addSibling(d, ids.me, 'male', 'older'))
      .do('sister', (d) => ops.addSibling(d, ids.me, 'female', 'younger'))
      .do('sisterHusband', (d) => ops.addSpouse(d, ids.sister))
      .do('stepfather', (d) => ops.addSpouse(d, ids.mother))
      .do('husband', (d) => ops.addSpouse(d, ids.me))
      .do('husbandFather', (d) => ops.addParent(d, ids.husband, 'male'))
      .do('husbandOtherWife', (d) => ops.addSpouse(d, ids.husband))
    b.do('stepson', (d) => ops.addChild(d, ids.husband, 'male', b.union('husband', 'husbandOtherWife').id))
      .do('daughter', (d) => ops.addChild(d, ids.me, 'female', b.union('me', 'husband').id))
      .do('sonInLaw', (d) => ops.addSpouse(d, ids.daughter))
    return b
  }

  it('mirrors the rules', () => {
    const b = womanFamily()
    expect(status(b, 'me', 'father')).toEqual({ status: 'mahram', basis: 'nasab' })
    expect(status(b, 'me', 'brother')).toEqual({ status: 'mahram', basis: 'nasab' })
    for (const who of ['husbandFather', 'stepson', 'sonInLaw', 'stepfather'])
      expect(status(b, 'me', who), who).toEqual({ status: 'mahram', basis: 'musaharah' })
    expect(status(b, 'me', 'sisterHusband')).toEqual({ status: 'cannot-marry-now', basis: 'jam' })
    expect(status(b, 'me', 'husband')).toBeUndefined()
  })

  it('stepfather is mahram only if his marriage to her mother was consummated', () => {
    const b = womanFamily()
    b.do(null, (d) => ops.editUnion(d, b.union('mother', 'stepfather').id, { consummated: false }))
    expect(status(b, 'me', 'stepfather').status).toBe('non-mahram')
  })
})

describe('dukhul implied by children', () => {
  it('a stepdaughter is mahram when the couple has children, even with the box unticked', () => {
    const b = build('Me', 'male')
    const { ids } = b
    b.do('wife', (d) => ops.addSpouse(d, ids.me))
      .do('wifesEx', (d) => ops.addSpouse(d, ids.wife))
      .do('stepdaughter', (d) => ops.addChild(d, ids.wife, 'female', b.union('wife', 'wifesEx').id))
      .do('son', (d) => ops.addChild(d, ids.me, 'male', b.union('me', 'wife').id))
    b.do(null, (d) => ops.editUnion(d, b.union('me', 'wife').id, { consummated: false }))
    expect(mahram(b.doc, ids.me)[ids.stepdaughter].status).toBe('mahram')
  })
})
