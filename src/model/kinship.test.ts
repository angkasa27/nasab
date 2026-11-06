import { describe, expect, it } from 'vitest'
import * as ops from './ops'
import { label, relationships, resolvePerspective } from './kinship'
import { family, labelOf, t } from './fixtures'

describe('relationship labels', () => {
  it('labels the core family', () => {
    const { doc, ids } = family()
    expect(labelOf(doc, ids.father)).toBe('Father')
    expect(labelOf(doc, ids.bigBro)).toBe('Older brother')
    expect(labelOf(doc, ids.littleSis)).toBe('Younger sister')
    expect(labelOf(doc, ids.uncleOld)).toBe('Uncle')
    expect(relationships(doc)[ids.uncleOld][0].key).toBe('uncle_aunt_older')
    expect(labelOf(doc, ids.cousin)).toBe('Cousin')
    expect(labelOf(doc, ids.wife)).toBe('Wife')
    expect(labelOf(doc, ids.son)).toBe('Son')
    expect(labelOf(doc, ids.wifeFather)).toBe('Father-in-law')
    expect(labelOf(doc, ids.wifeAunt)).toBe("Wife's aunt")
    // The uncle's auto-created Unknown wife is an aunt by marriage.
    const uncleWife = ops.partnerOf(ops.unionsOf(doc, ids.uncleOld)[0], ids.uncleOld)
    expect(labelOf(doc, uncleWife)).toBe('Aunt')
  })

  it("labels a relative's spouse and chained in-laws", () => {
    const b = family()
    b.do('cousinWife', (d) => ops.addSpouse(d, b.ids.cousin))
    expect(labelOf(b.doc, b.ids.cousinWife)).toBe("Cousin's wife")
    b.do('sonWife', (d) => ops.addSpouse(d, b.ids.son))
    b.do('sonWifeMom', (d) => ops.addParent(d, b.ids.sonWife, 'female'))
    expect(labelOf(b.doc, b.ids.sonWifeMom)).toBe("Daughter-in-law's mother")
  })

  it('handles half-siblings, step-parents, multiple births, great-grandparents', () => {
    const b = family()
    const { ids } = b
    b.do('stepmom', (d) => ops.addSpouse(d, ids.father))
    b.do('halfBro', (d) => ops.addChild(d, ids.father, 'male', b.union('father', 'stepmom').id))
    expect(labelOf(b.doc, ids.stepmom)).toBe('Stepmother')
    expect(labelOf(b.doc, ids.halfBro)).toBe('Half-brother')

    b.do('twin', (d) => ops.addSibling(d, ids.me, 'female', 'twin'))
    expect(labelOf(b.doc, ids.twin)).toBe('Twin sister')
    b.do('trip', (d) => ops.addSibling(d, ids.me, 'male', 'twin'))
    expect(labelOf(b.doc, ids.trip)).toBe('Triplet brother')

    b.do('gf', (d) => ops.addParent(d, ids.father, 'male'))
      .do('ggf', (d) => ops.addParent(d, ids.gf, 'male'))
      .do('gggf', (d) => ops.addParent(d, ids.ggf, 'male'))
    expect(labelOf(b.doc, ids.gf)).toBe('Grandfather')
    expect(labelOf(b.doc, ids.ggf)).toBe('Great-grandfather')
    expect(labelOf(b.doc, ids.gggf)).toBe('Great-great-grandfather')
  })

  it('prefers the shortest path, blood first, and marks divorce', () => {
    const b = family()
    const { ids } = b
    b.do(null, (d) => ops.linkSpouse(d, ids.cousin, ids.wifeAunt))
    expect(relationships(b.doc)[ids.wifeAunt].map((r) => label(t, r))).toContain("Wife's aunt")

    const u = ops.unionsOf(b.doc, ids.me)[0]
    b.do(null, (d) => ops.editUnion(d, u.id, { status: 'divorced' }))
    expect(labelOf(b.doc, ids.wife)).toBe('Ex-wife')
    expect(labelOf(b.doc, ids.wifeFather)).toBe('Former father-in-law')
    expect(labelOf(b.doc, ids.son)).toBe('Son')
  })
})

describe('perspective', () => {
  it("relabels everyone from another person's point of view", () => {
    const { doc, ids } = family()
    const fromUncle = (id: string) => labelOf(doc, id, 0, ids.uncleOld)
    expect(fromUncle(ids.uncleOld)).toBe('Viewpoint')
    expect(fromUncle(ids.me)).toBe('Nephew')
    expect(fromUncle(ids.father)).toBe('Younger brother')
    expect(fromUncle(ids.cousin)).toBe('Son')
    expect(fromUncle(ids.son)).toBe("Nephew's son")
    const fromWife = (id: string) => labelOf(doc, id, 0, ids.wife)
    expect(fromWife(ids.me)).toBe('Husband')
    expect(fromWife(ids.wifeAunt)).toBe('Aunt')
    expect(fromWife(ids.father)).toBe('Father-in-law')
  })

  it('falls back to the tree root when the saved perspective is gone', () => {
    const { doc, ids } = family()
    expect(resolvePerspective(doc, ids.wife)).toBe(ids.wife)
    expect(resolvePerspective(doc, 'deleted-person')).toBe(doc.rootId)
    expect(resolvePerspective(doc, null)).toBe(doc.rootId)
  })
})
