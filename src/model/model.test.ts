import { describe, expect, it } from 'vitest'
import i18next from 'i18next'
import en from '../locales/en.json'
import type { TreeDoc } from './types'
import * as ops from './ops'
import { label, relationships } from './kinship'
import { generations } from '../layout/generations'
import { layout } from '../layout/layout'

await i18next.init({ lng: 'en', resources: { en: { translation: en } } })

function ok(r: ops.Result) {
  if ('error' in r) throw new Error(r.error)
  return r
}

/** Tiny builder: each step applies an op and names the focused person. */
function build() {
  let doc = ops.createTree('Me', 'male')
  const ids: Record<string, string> = { me: doc.meId }
  const api = {
    get doc() {
      return doc
    },
    ids,
    do(name: string | null, r: (d: TreeDoc) => ops.Result) {
      const res = ok(r(doc))
      doc = res.doc
      if (name && res.focus) {
        ids[name] = res.focus
        doc = ok(ops.editPerson(doc, res.focus, { name })).doc
      }
      return api
    },
  }
  return api
}

const labelOf = (doc: TreeDoc, id: string, i = 0) => label(i18next.t as never, relationships(doc)[id][i])

function family() {
  const b = build()
  const { ids } = b
  b.do('father', (d) => ops.addParent(d, ids.me, 'male'))
    .do('mother', (d) => ops.addParent(d, ids.me, 'female'))
    .do('bigBro', (d) => ops.addSibling(d, ids.me, 'male', 'older'))
    .do('littleSis', (d) => ops.addSibling(d, ids.me, 'female', 'younger'))
    .do('uncleOld', (d) => ops.addSibling(d, ids.father, 'male', 'older'))
    .do('cousin', (d) => ops.addChild(d, ids.uncleOld, 'male'))
    .do('wife', (d) => ops.addSpouse(d, ids.me))
    .do('son', (d) => ops.addChild(d, ids.me, 'male'))
    .do('wifeFather', (d) => ops.addParent(d, ids.wife, 'male'))
    .do('wifeAunt', (d) => ops.addSibling(d, ids.wifeFather, 'female', 'younger'))
  return b
}

describe('ops', () => {
  it('creates placeholder parents and keeps birth order', () => {
    const { doc, ids } = family()
    const pu = ops.parentUnion(doc, ids.me)!
    expect(pu.partners).toEqual([ids.father, ids.mother])
    const order = [...pu.children].sort((a, b) => doc.people[a].birthOrder - doc.people[b].birthOrder)
    expect(order).toEqual([ids.bigBro, ids.me, ids.littleSis])
    // Uncle was added before father's parents existed → Unknown grandparents created.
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

  it('gives the spouse the opposite gender', () => {
    const { doc, ids } = family()
    expect(doc.people[ids.wife].gender).toBe('female')
  })

  it('validates linkSpouse', () => {
    const { doc, ids } = family()
    expect(ops.linkSpouse(doc, ids.me, ids.bigBro)).toHaveProperty('error')
    expect(ops.linkSpouse(doc, ids.me, ids.littleSis)).toHaveProperty('error')
    expect(ops.linkSpouse(doc, ids.me, ids.wife)).toHaveProperty('error')
    expect(ops.linkSpouse(doc, ids.cousin, ids.wifeAunt)).toHaveProperty('doc')
  })

  it('refuses a delete that cuts people off, and prunes orphan placeholders', () => {
    const { doc, ids } = family()
    expect(ops.deletePerson(doc, ids.me)).toHaveProperty('error')
    // Deleting the wife would strand her named father and aunt.
    expect(ops.deletePerson(doc, ids.wife)).toHaveProperty('error')
    // Deleting the uncle keeps the Unknown grandparents (still father's parents) and drops nothing else.
    const r = ok(ops.deletePerson(doc, ids.cousin))
    expect(Object.keys(r.doc.people)).toHaveLength(Object.keys(doc.people).length - 1)
    // Deleting a parent leaves an Unknown in their slot so the children stay attached.
    const b = build()
    b.do('dad', (d) => ops.addParent(d, b.ids.me, 'male'))
    const after = ok(ops.deletePerson(b.doc, b.ids.dad)).doc
    const pu = ops.parentUnion(after, b.ids.me)!
    expect(pu.partners.every((p) => after.people[p] && ops.isPlaceholder(after.people[p]))).toBe(true)
  })
})

describe('family data for mahram/waris', () => {
  it('defaults: Muslim, consummated; older saves are filled in', () => {
    const { doc, ids } = family()
    expect(doc.people[ids.me].muslim).toBe(true)
    expect(ops.unionsOf(doc, ids.me)[0].consummated).toBe(true)
    const old = structuredClone(doc) as unknown as { people: Record<string, Record<string, unknown>>; unions: Record<string, Record<string, unknown>> }
    delete old.people[ids.me].muslim
    for (const u of Object.values(old.unions)) delete u.consummated
    const fixed = ops.normalize(old as unknown as typeof doc)
    expect(fixed.people[ids.me].muslim).toBe(true)
    expect(Object.values(fixed.unions).every((u) => u.consummated)).toBe(true)
  })
})

describe('kinship', () => {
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
    // Uncle's auto-created Unknown wife is an aunt by marriage.
    const uncleWife = ops.partnerOf(ops.unionsOf(doc, ids.uncleOld)[0], ids.uncleOld)
    expect(labelOf(doc, uncleWife)).toBe('Aunt')
  })

  it("labels a relative's spouse", () => {
    const b = family()
    b.do('cousinWife', (d) => ops.addSpouse(d, b.ids.cousin))
    expect(labelOf(b.doc, b.ids.cousinWife)).toBe("Cousin's wife")
    b.do('cousinWifeMom', (d) => ops.addParent(d, b.ids.cousinWife, 'female'))
    b.do('sonWife', (d) => ops.addSpouse(d, b.ids.son))
    b.do('sonWifeMom', (d) => ops.addParent(d, b.ids.sonWife, 'female'))
    expect(labelOf(b.doc, b.ids.sonWifeMom)).toBe("Daughter-in-law's mother")
  })

  it('handles half-siblings, multiple births, great-grandparents', () => {
    const b = family()
    const { ids } = b
    b.do('stepmom', (d) => ops.addSpouse(d, ids.father))
    const u2 = ops.unionsOf(b.doc, ids.father).find((u) => u.partners.includes(ids.stepmom))!
    b.do('halfBro', (d) => ops.addChild(d, ids.father, 'male', u2.id))
    expect(labelOf(b.doc, ids.stepmom)).toBe('Stepmother')
    expect(labelOf(b.doc, ids.halfBro)).toBe('Half-brother')

    b.do('twin', (d) => ops.addSibling(d, ids.me, 'female', 'twin'))
    expect(labelOf(b.doc, ids.twin)).toBe('Twin sister')
    b.do('trip', (d) => ops.addSibling(d, ids.me, 'male', 'twin'))
    expect(labelOf(b.doc, ids.trip)).toBe('Triplet brother')

    b.do('gf', (d) => ops.addParent(d, ids.father, 'male'))
      .do('ggf', (d) => ops.addParent(d, ids.gf, 'male'))
      .do('gggf', (d) => ops.addParent(d, ids.ggf, 'male'))
    expect(labelOf(b.doc, ids.ggf)).toBe('Great-grandfather')
    expect(labelOf(b.doc, ids.gggf)).toBe('Great-great-grandfather')
  })

  it('prefers the shortest path, blood first, and marks divorce', () => {
    const b = family()
    const { ids } = b
    b.do(null, (d) => ops.linkSpouse(d, ids.cousin, ids.wifeAunt))
    const rels = relationships(b.doc)[ids.wifeAunt]
    // Cousin's wife (via P P C C S = 4 compressed hops) vs wife's aunt (S P P C): both length 5 steps → both listed.
    expect(rels.map((r) => label(i18next.t as never, r))).toContain("Wife's aunt")

    const u = ops.unionsOf(b.doc, ids.me)[0]
    b.do(null, (d) => ops.editUnion(d, u.id, { status: 'divorced' }))
    expect(labelOf(b.doc, ids.wife)).toBe('Ex-wife')
    expect(labelOf(b.doc, ids.wifeFather)).toBe('Former father-in-law')
    expect(labelOf(b.doc, ids.son)).toBe('Son')
  })
})

describe('layout', () => {
  it('puts a cross-generation couple on two rows and their child under the lower one', async () => {
    const b = family()
    const { ids } = b
    b.do(null, (d) => ops.linkSpouse(d, ids.cousin, ids.wifeAunt))
    const u = ops.unionsOf(b.doc, ids.cousin).find((x) => x.partners.includes(ids.wifeAunt))!
    b.do('kid', (d) => ops.addChild(d, ids.cousin, 'female', u.id))
    const g = generations(b.doc)
    expect(g.get(ids.cousin)).toBe(0)
    expect(g.get(ids.wifeAunt)).toBe(-1)
    expect(g.get(ids.kid)).toBe(1)
    expect(g.get(ids.wife)).toBe(0)

    const l = await layout(b.doc)
    const y = Object.fromEntries(l.people.map((p) => [p.id, p.y]))
    const x = Object.fromEntries(l.people.map((p) => [p.id, p.x]))
    // Father's siblings stay together: nobody from Dewi's family between uncle and father.
    for (const p of [ids.wifeAunt, ids.wifeFather]) expect(x[p] < x[ids.uncleOld] || x[p] > x[ids.father]).toBe(true)
    // A wife with her own family sits right after my sibling block, so the two families' lines don't overlap.
    const lastSibling = Math.max(...[ids.bigBro, ids.me, ids.littleSis].map((id) => x[id]))
    expect(x[ids.wife]).toBe(lastSibling + 180 + 56)
    expect(y[ids.me]).toBe(y[ids.wife])
    expect(y[ids.wifeAunt]).toBeLessThan(y[ids.cousin])
    // No two cards overlap within a row.
    for (const a of l.people)
      for (const c of l.people)
        if (a !== c && a.y === c.y) expect(Math.abs(a.x - c.x)).toBeGreaterThanOrEqual(180)
  })

  it('centres an only child between father and mother', async () => {
    const b = build()
    b.do('dad', (d) => ops.addParent(d, b.ids.me, 'male'))
    const l = await layout(b.doc)
    const x = Object.fromEntries(l.people.map((p) => [p.id, p.x]))
    const mom = ops.partnerOf(ops.parentUnion(b.doc, b.ids.me)!, b.ids.dad)
    expect(x[b.ids.me]).toBe((x[b.ids.dad] + x[mom]) / 2)
  })

  it('collapsing hides descendants', async () => {
    const { doc, ids } = family()
    const l = await layout(doc, new Set([ids.me]))
    expect(l.people.map((p) => p.id)).not.toContain(ids.son)
    expect(l.people.map((p) => p.id)).toContain(ids.wife)
  })
})
