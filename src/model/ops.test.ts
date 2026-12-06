import { describe, expect, it } from 'vitest'
import * as ops from './ops'
import { build, family, ok } from './fixtures'

describe('adding relatives', () => {
  it('creates placeholder parents and keeps birth order', () => {
    const { doc, ids } = family()
    const pu = ops.parentUnion(doc, ids.me)!
    expect(pu.partners).toEqual([ids.father, ids.mother])
    const order = [...pu.children].sort((a, b) => doc.people[a].birthOrder - doc.people[b].birthOrder)
    expect(order).toEqual([ids.bigBro, ids.me, ids.littleSis])
    // The uncle was added before the father's parents existed → Unknown grandparents created.
    const gpu = ops.parentUnion(doc, ids.father)!
    expect(gpu.partners.every((p) => ops.isPlaceholder(doc.people[p]))).toBe(true)
  })

  it('inserts between siblings', () => {
    const b = family()
    b.do('midBro', (d) => ops.addSibling(d, b.ids.me, 'male', 'older'))
    const bo = (n: string) => b.doc.people[b.ids[n]].birthOrder
    expect(bo('bigBro')).toBeLessThan(bo('midBro'))
    expect(bo('midBro')).toBeLessThan(bo('me'))
  })

  it('gives a twin the same birth order and group', () => {
    const b = family()
    b.do('twin', (d) => ops.addSibling(d, b.ids.me, 'female', 'twin'))
    const [me, twin] = [b.doc.people[b.ids.me], b.doc.people[b.ids.twin]]
    expect(twin.birthOrder).toBe(me.birthOrder)
    expect(twin.multipleBirthGroup).toBe(me.multipleBirthGroup)
    expect(me.multipleBirthGroup).not.toBeNull()
  })

  it('gives the spouse the opposite gender, and orders spouses', () => {
    const b = family()
    expect(b.doc.people[b.ids.wife].gender).toBe('female')
    b.do('wife2', (d) => ops.addSpouse(d, b.ids.me))
    expect(ops.unionsOf(b.doc, b.ids.me).map((u) => ops.partnerOf(u, b.ids.me))).toEqual([b.ids.wife, b.ids.wife2])
  })

  it('adds a child with an Unknown spouse when there is none', () => {
    const b = build()
    b.do('kid', (d) => ops.addChild(d, b.ids.me, 'female'))
    const u = ops.parentUnion(b.doc, b.ids.kid)!
    expect(u.partners).toContain(b.ids.me)
    expect(ops.isPlaceholder(b.doc.people[ops.partnerOf(u, b.ids.me)])).toBe(true)
  })

  it('focuses the existing parent instead of adding a second one', () => {
    const b = family()
    const r = ok(ops.addParent(b.doc, b.ids.me, 'male'))
    expect(r.focus).toBe(b.ids.father)
    expect(Object.keys(r.doc.people)).toHaveLength(Object.keys(b.doc.people).length)
  })
})

describe('linking spouses', () => {
  it('validates linkSpouse', () => {
    const { doc, ids } = family()
    expect(ops.linkSpouse(doc, ids.me, ids.bigBro)).toHaveProperty('error') // same gender
    expect(ops.linkSpouse(doc, ids.me, ids.littleSis)).toHaveProperty('error') // sibling
    expect(ops.linkSpouse(doc, ids.me, ids.wife)).toHaveProperty('error') // already spouses
    expect(ops.linkSpouse(doc, ids.me, ids.mother)).toHaveProperty('error') // parent
    expect(ops.linkSpouse(doc, ids.cousin, ids.wifeAunt)).toHaveProperty('doc')
  })

  it('offers only opposite-gender non-spouses who are not mahram as link candidates', () => {
    const { doc, ids } = family()
    const names = ops.linkCandidates(doc, ids.me).map((p) => p.id)
    expect(names).toContain(ids.wifeAunt)
    expect(names).not.toContain(ids.wife)
    expect(names).not.toContain(ids.bigBro)
    expect(names).not.toContain(ids.mother) // nasab
    expect(names).not.toContain(ids.littleSis) // nasab
    const r = ok(ops.addParent(doc, ids.wife, 'female'))
    expect(ops.linkCandidates(r.doc, ids.me).map((p) => p.id)).not.toContain(r.focus) // musaharah: wife's mother
  })
})

describe('deleting and editing', () => {
  it('refuses a delete that cuts people off, and keeps children attached', () => {
    const { doc, ids } = family()
    expect(ops.deletePerson(doc, ids.me)).toHaveProperty('error') // the tree root
    expect(ops.deletePerson(doc, ids.wife)).toHaveProperty('error') // would strand her named father and aunt
    const r = ok(ops.deletePerson(doc, ids.cousin))
    expect(Object.keys(r.doc.people)).toHaveLength(Object.keys(doc.people).length - 1)
    // Deleting a parent leaves an Unknown in their slot.
    const b = build()
    b.do('dad', (d) => ops.addParent(d, b.ids.me, 'male'))
    const after = ok(ops.deletePerson(b.doc, b.ids.dad)).doc
    const pu = ops.parentUnion(after, b.ids.me)!
    expect(pu.partners.every((p) => after.people[p] && ops.isPlaceholder(after.people[p]))).toBe(true)
  })

  it('clears details back to a placeholder', () => {
    const { doc, ids } = family()
    const edited = ok(ops.editPerson(doc, ids.father, { birth: { year: 1960 }, deceased: true, muslim: false })).doc
    const cleared = ok(ops.clearDetails(edited, ids.father)).doc.people[ids.father]
    expect(ops.isPlaceholder(cleared)).toBe(true)
    expect(cleared.muslim).toBe(true)
  })

  it('moves the tree root, and the old root can then be deleted', () => {
    const b = build()
    b.do('wife', (d) => ops.addSpouse(d, b.ids.me))
    const moved = ok(ops.setRoot(b.doc, b.ids.wife)).doc
    expect(moved.rootId).toBe(b.ids.wife)
    expect(ops.deletePerson(b.doc, b.ids.me)).toHaveProperty('error') // still the root here
    expect(Object.keys(ok(ops.deletePerson(moved, b.ids.me)).doc.people)).toEqual([b.ids.wife])
  })

  it('edits marriages', () => {
    const { doc, ids } = family()
    const u = ops.unionsOf(doc, ids.me)[0]
    const d = ok(ops.editUnion(doc, u.id, { status: 'divorced', consummated: false })).doc.unions[u.id]
    expect([d.status, d.consummated]).toEqual(['divorced', false])
  })
})

describe('linking spouses', () => {
  it('refuses half-siblings, not just full siblings', () => {
    const b = build()
    const { ids } = b
    b.do('dad', (d) => ops.addParent(d, ids.me, 'male'))
      .do('dadsWife2', (d) => ops.addSpouse(d, ids.dad))
      .do('halfSister', (d) => ops.addChild(d, ids.dad, 'female', b.union('dad', 'dadsWife2').id))
    expect(ops.linkSpouse(b.doc, ids.me, ids.halfSister)).toEqual({ error: 'errors.siblingsSpouses' })
  })
})

describe('helpers the UI shows', () => {
  it('warns when known birth years contradict the birth order', () => {
    const b = family()
    expect(ops.birthOrderClash(b.doc, b.ids.me)).toBeNull()
    b.do(null, (d) => ops.editPerson(d, b.ids.me, { birth: { year: 1990 } }))
    b.do(null, (d) => ops.editPerson(d, b.ids.bigBro, { birth: { year: 1995 } })) // "older" brother born later
    expect(ops.birthOrderClash(b.doc, b.ids.me)?.id).toBe(b.ids.bigBro)
    b.do(null, (d) => ops.editPerson(d, b.ids.bigBro, { birth: { year: 1985 } }))
    expect(ops.birthOrderClash(b.doc, b.ids.me)).toBeNull()
  })

})

describe('family data for mahram and waris', () => {
  it('defaults to Muslim and consummated, and fills both in for older saves', () => {
    const { doc, ids } = family()
    expect(doc.people[ids.me].muslim).toBe(true)
    expect(ops.unionsOf(doc, ids.me)[0].consummated).toBe(true)
    const old = structuredClone(doc) as unknown as {
      people: Record<string, Record<string, unknown>>
      unions: Record<string, Record<string, unknown>>
      rootId?: string
      meId?: string
    }
    delete old.people[ids.me].muslim
    for (const u of Object.values(old.unions)) delete u.consummated
    old.meId = old.rootId
    delete old.rootId
    const fixed = ops.normalize(old as unknown as typeof doc)
    expect(fixed.people[ids.me].muslim).toBe(true)
    expect(Object.values(fixed.unions).every((u) => u.consummated)).toBe(true)
    expect(fixed.rootId).toBe(ids.me)
    expect('meId' in fixed).toBe(false)
  })
})

describe('setGender', () => {
  it('switches someone without a spouse or children, and refuses once they have one', () => {
    const { doc, ids } = family()
    const r = ops.setGender(doc, ids.littleSis, 'male')
    expect('doc' in r && r.doc.people[ids.littleSis].gender).toBe('male')
    expect(ops.setGender(doc, ids.father, 'female')).toEqual({ error: 'errors.genderLocked', params: undefined })
  })
})
