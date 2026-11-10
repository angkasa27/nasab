import { describe, expect, it } from 'vitest'
import * as ops from '../model/ops'
import type { TreeDoc } from '../model/types'
import { build, family, idByName, indonesianTree, prophetTree } from '../model/fixtures'
import { generations } from './generations'
import { CARD, GRID, hiddenAbove, hiddenBelow, layout, upKey, type Layout } from './layout'

const centre = (l: Layout, id: string) => l.people.find((p) => p.id === id)!.x + CARD.w / 2
const pos = (l: Layout) => Object.fromEntries(l.people.map((p) => [p.id, p]))

/** Shown cards never overlap within a row, with some branches folded. */
function invariantsWith(doc: TreeDoc, collapsed: Set<string>) {
  const l = layout(doc, collapsed)
  for (const a of l.people)
    for (const c of l.people) if (a !== c && a.y === c.y) expect(Math.abs(a.x - c.x)).toBeGreaterThanOrEqual(CARD.w)
  return l
}

/** Rules every layout must keep, whatever the UI looks like. */
function invariants(doc: TreeDoc) {
  const l = layout(doc)
  const at = pos(l)
  // Everything sits on the dot grid: card corners, and the marriage dots' centres.
  for (const p of l.people) expect([Math.abs(p.x % GRID), Math.abs(p.y % GRID)], 'card on grid').toEqual([0, 0])
  // Marriage lines below the cards run along grid lines too (the dot's centre is the line).
  for (const u of l.unions) if (!u.side) expect(Math.abs((u.y + 5) % GRID), 'bracket on grid').toBe(0)
  // Everyone visible is placed.
  expect(l.people).toHaveLength(Object.keys(doc.people).length)
  // No two cards overlap within a row.
  for (const a of l.people)
    for (const c of l.people) if (a !== c && a.y === c.y) expect(Math.abs(a.x - c.x)).toBeGreaterThanOrEqual(CARD.w)
  // Marriage brackets and children's bars stay between the rows they connect, never through cards.
  const rowYs = [...new Set(l.people.map((p) => p.y))].sort((a, b) => a - b)
  const nextRow = (y: number) => rowYs.find((r) => r > y) ?? Infinity
  for (const u of l.unions) {
    const partnerY = Math.max(...doc.unions[u.id].partners.map((p) => at[p].y))
    expect(u.y).toBeGreaterThanOrEqual(partnerY)
    expect(u.y).toBeLessThan(nextRow(partnerY))
  }
  for (const e of l.edges)
    if (e.kind === 'child') {
      const u = l.unions.find((x) => x.id === e.source)!
      expect(e.barY!).toBeGreaterThan(u.y)
      expect(e.barY!).toBeLessThan(at[e.target].y)
    }
  return l
}

describe('layout rules', () => {
  it('hold for the Budi family', () => invariants(family().doc))
  it('hold for the Prophet ﷺ example', () => invariants(prophetTree()))
  it('hold for the Indonesian family sample', () => invariants(indonesianTree()))

  it("in-laws sit above their own children, not halfway to a daughter who married into another family", () => {
    // Anisa sits next to her husband Rizky, far from her brother Rizal. Their parents belong above Rizal.
    const doc = indonesianTree()
    const l = invariants(doc)
    const [suryadi, rina, rizal] = ['Suryadi', 'Rina Marlina', 'Rizal Firmansyah'].map((n) => centre(l, idByName(doc, n)))
    expect(rizal).toBeGreaterThan(suryadi)
    expect(rizal).toBeLessThan(rina)
  })
})

describe('layout', () => {
  it('puts a cross-generation couple on two rows and their child under the lower one', () => {
    const b = family()
    const { ids } = b
    b.do(null, (d) => ops.linkSpouse(d, ids.cousin, ids.wifeAunt))
    b.do('kid', (d) => ops.addChild(d, ids.cousin, 'female', b.union('cousin', 'wifeAunt').id))
    const g = generations(b.doc)
    expect([g.get(ids.cousin), g.get(ids.wifeAunt), g.get(ids.kid), g.get(ids.wife)]).toEqual([0, -1, 1, 0])

    const l = invariants(b.doc)
    const at = pos(l)
    // Father's siblings stay together: nobody from the wife's family between uncle and father.
    for (const p of [ids.wifeAunt, ids.wifeFather]) expect(at[p].x < at[ids.uncleOld].x || at[p].x > at[ids.father].x).toBe(true)
    // A wife with her own family sits with her family, under her parents, not inside my sibling block.
    const wifeMother = ops.parentUnion(b.doc, ids.wife)!.partners[1]
    expect(centre(l, ids.wife)).toBe((centre(l, ids.wifeFather) + centre(l, wifeMother)) / 2)
    const siblings = [ids.bigBro, ids.me, ids.littleSis].map((id) => at[id].x)
    expect(at[ids.wife].x < Math.min(...siblings) || at[ids.wife].x > Math.max(...siblings)).toBe(true)
    expect(at[ids.me].y).toBe(at[ids.wife].y)
    expect(at[ids.wifeAunt].y).toBeLessThan(at[ids.cousin].y)
  })

  it('centres an only child between father and mother', () => {
    const b = build()
    b.do('dad', (d) => ops.addParent(d, b.ids.me, 'male'))
    const l = layout(b.doc)
    const mom = ops.partnerOf(ops.parentUnion(b.doc, b.ids.me)!, b.ids.dad)
    expect(centre(l, b.ids.me)).toBe((centre(l, b.ids.dad) + centre(l, mom)) / 2)
  })

  it('puts each wife above the children of that marriage', () => {
    const doc = prophetTree()
    const l = layout(doc)
    const n = (name: string) => centre(l, idByName(doc, name))
    expect(n('al-Abbas ibn Abd al-Muttalib')).toBe(n('Nutaylah bint Janab'))
    expect(n('Abu Lahab')).toBe(n('Lubna bint Hajar'))
    expect((n('Hamzah ibn Abd al-Muttalib') + n('Safiyyah bint Abd al-Muttalib')) / 2).toBe(n('Halah bint Wuhayb'))
    expect(n('Muhammad ﷺ')).toBe((n('Abdullah ibn Abd al-Muttalib') + n('Aminah bint Wahb')) / 2)
  })

  it('draws neighbouring spouses with a side line', () => {
    const doc = prophetTree()
    const l = layout(doc)
    const u = ops.unionsOf(doc, idByName(doc, 'Muhammad ﷺ'))
    const side = (id: string) => l.unions.find((x) => x.id === id)!.side
    expect(side(u[0].id)).toBe(true) // Khadijah sits right next to him
    expect(side(u[1].id)).toBe(false) // Sawdah has Khadijah in between → bracket
  })

  it('collapsing a couple hides their descendants but keeps the couple', () => {
    const { doc, ids } = family()
    const couple = Object.values(doc.unions).find((u) => u.partners.includes(ids.me) && u.partners.includes(ids.wife))!
    const shown = layout(doc, new Set([couple.id])).people.map((p) => p.id)
    expect(shown).not.toContain(ids.son)
    expect(shown).toContain(ids.me)
    expect(shown).toContain(ids.wife)
  })

  it('collapsing one marriage keeps the children of another', () => {
    const { doc: d0, ids } = family()
    const first = Object.values(d0.unions).find((u) => u.partners.includes(ids.me) && u.partners.includes(ids.wife))!
    const r1 = ops.addSpouse(d0, ids.me)
    if (!('doc' in r1)) throw new Error('addSpouse failed')
    const second = ops.unionsOf(r1.doc, ids.me).find((u) => u.id !== first.id)!
    const r2 = ops.addChild(r1.doc, ids.me, 'female', second.id)
    if (!('doc' in r2)) throw new Error('addChild failed')
    const shown = layout(r2.doc, new Set([first.id])).people.map((p) => p.id)
    expect(shown).not.toContain(ids.son)
    expect(shown).toContain(r2.focus)
  })
})

describe('folding the parents\' side', () => {
  const names = (doc: TreeDoc, ids: Iterable<string>) => [...ids].map((id) => doc.people[id].name).sort()

  it("hides the mother's parents and siblings' families, keeping her and her children", () => {
    const doc = indonesianTree()
    const siti = idByName(doc, 'Siti Aminah')
    expect(names(doc, hiddenAbove(doc, siti))).toEqual(['Ahmad Fauzi', 'H. Abdul Rahman', 'Hana Salsabila', 'Hj. Fatimah', 'Nur Aini'])
    const l = layout(doc, new Set([upKey(siti)]))
    expect(l.people).toHaveLength(Object.keys(doc.people).length - 5)
    // With her family away, she sits right next to her husband: a straight side-to-side line.
    const couple = ops.parentUnion(doc, idByName(doc, 'Rizky Pratama'))!
    expect(l.unions.find((u) => u.id === couple.id)!.side).toBe(true)
  })

  it("folding above an uncle shows just his branch, even hiding the root", () => {
    const doc = indonesianTree()
    const joko = idByName(doc, 'Joko Purnomo')
    const hidden = hiddenAbove(doc, joko)
    const shown = Object.keys(doc.people).filter((p) => !hidden.has(p)).map((p) => doc.people[p].name).sort()
    expect(shown).toEqual(['Bayu Aji', 'Citra Kirana', 'Joko Purnomo', 'Lestari', 'Wulan Sari'])
    expect(hidden.has(doc.rootId)).toBe(true)
    expect(invariantsWith(doc, new Set([upKey(joko)])).people).toHaveLength(5)
  })


  it('when I married my cousin, folding above me stops at our shared grandparents', () => {
    const b = family()
    b.do('cousinWife', (d) => ops.addChild(d, b.ids.uncleOld, 'female'))
      .do(null, (d) => ops.linkSpouse(d, b.ids.me, b.ids.cousinWife))
    const hidden = hiddenAbove(b.doc, b.ids.me)
    // My parents and siblings hide; the grandparents are hers too, so they stay, with my uncle (her father).
    for (const k of ['father', 'mother', 'bigBro', 'littleSis']) expect(hidden.has(b.ids[k]), k).toBe(true)
    for (const k of ['me', 'cousinWife', 'son', 'wife', 'uncleOld', 'cousin']) expect(hidden.has(b.ids[k]), k).toBe(false)
  })

  it("still folds when a grandchild married a cousin from that side; the spouse stays, her parents hide", () => {
    let doc = indonesianTree()
    const siti = idByName(doc, 'Siti Aminah')
    const r = ops.addChild(doc, idByName(doc, 'Hana Salsabila'), 'female')
    if (!('doc' in r)) throw new Error()
    const putri = r.focus!
    const linked = ops.linkSpouse(r.doc, idByName(r.doc, 'Muhammad Alif'), putri)
    if (!('doc' in linked)) throw new Error()
    doc = linked.doc
    const hidden = hiddenAbove(doc, siti)
    expect(hidden.has(putri)).toBe(false) // Alif's wife stays beside him
    expect(hidden.has(idByName(doc, 'Hana Salsabila'))).toBe(true)
    expect(hidden.has(idByName(doc, 'H. Abdul Rahman'))).toBe(true)
    expect(invariantsWith(doc, new Set([upKey(siti)]))).toBeTruthy()
  })

  it("still folds when her cousin married into her husband's family; the cousin stays with him", () => {
    let doc = indonesianTree()
    const siti = idByName(doc, 'Siti Aminah')
    const step = (r: ops.Result) => {
      if (!('doc' in r)) throw new Error(r.error)
      doc = r.doc
      return r.focus!
    }
    const greatAunt = step(ops.addSibling(doc, idByName(doc, 'H. Abdul Rahman'), 'female', 'younger'))
    const cousin = step(ops.addChild(doc, greatAunt, 'female'))
    step(ops.linkSpouse(doc, idByName(doc, 'Joko Purnomo'), cousin))
    const hidden = hiddenAbove(doc, siti)
    expect(hidden.has(cousin)).toBe(false) // spouses are one package: she stays with Om Joko
    expect(hidden.has(greatAunt)).toBe(true)
    expect(hidden.has(idByName(doc, 'Ahmad Fauzi'))).toBe(true)
    expect(hidden.has(idByName(doc, 'Joko Purnomo'))).toBe(false)
  })
})

describe('folding a couple down', () => {
  it("takes in-laws reached only through the folded branch with it", () => {
    // Folding Hadi & Siti hides their children, and Anisa's family too: it only hangs on Rizky.
    const doc = indonesianTree()
    const hadiSiti = ops.parentUnion(doc, doc.rootId)!.id
    const hidden = hiddenBelow(doc, hadiSiti)
    for (const n of ['Rizky Pratama', 'Ratna Sari', 'Anisa Rahmawati', 'Suryadi', 'Rizal Firmansyah', 'Muhammad Alif'])
      expect(hidden.has(idByName(doc, n)), n).toBe(true)
    for (const n of ['Hadi Susanto', 'Siti Aminah', 'Joko Purnomo']) expect(hidden.has(idByName(doc, n)), n).toBe(false)
  })

  it("keeps a grandchild married to a cousin's grandchild beside her, without his line up", () => {
    let doc = indonesianTree()
    const step = (r: ops.Result) => {
      if (!('doc' in r)) throw new Error(r.error)
      doc = r.doc
      return r.focus!
    }
    const alifSon = step(ops.addChild(doc, idByName(doc, 'Muhammad Alif'), 'male'))
    const ekoKid = step(ops.addChild(doc, idByName(doc, 'Eko Prasetyo'), 'female'))
    const ekoGrandchild = step(ops.addChild(doc, ekoKid, 'female'))
    step(ops.linkSpouse(doc, alifSon, ekoGrandchild))
    const couple = ops.unionsOf(doc, alifSon).find((u) => u.partners.includes(ekoGrandchild))!.id
    const baby = step(ops.addChild(doc, alifSon, 'male', couple))

    const rizkyAnisa = ops.unionsOf(doc, doc.rootId)[0].id
    const hidden = hiddenBelow(doc, rizkyAnisa)
    expect(hidden.has(idByName(doc, 'Muhammad Alif'))).toBe(true)
    expect(hidden.has(idByName(doc, 'Aisyah Zahra'))).toBe(true)
    // The couple's children hide; a grandchild married to someone still shown stays with them.
    expect(hidden.has(ekoGrandchild)).toBe(false)
    expect(hidden.has(alifSon)).toBe(false)
    expect(hidden.has(baby)).toBe(false)
    expect(invariantsWith(doc, new Set([rizkyAnisa]))).toBeTruthy()
  })
})

/** The Indonesian sample with relatives marrying each other across branches, in a loop. */
function fullCircleTree() {
  let doc = indonesianTree()
  const add = (r: ops.Result) => {
    if (!('doc' in r)) throw new Error(r.error)
    doc = r.doc
    return r.focus!
  }
  const id = (n: string) => idByName(doc, n)
  const couple = (a: string, b: string) => ops.unionsOf(doc, a).find((u) => u.partners.includes(b))!.id
  // Siti's cousin Laila marries Eko (Hadi's side).
  const sister = add(ops.addSibling(doc, id('H. Abdul Rahman'), 'female', 'younger'))
  const laila = add(ops.addChild(doc, sister, 'female'))
  add(ops.linkSpouse(doc, id('Eko Prasetyo'), laila))
  const salma = add(ops.addChild(doc, id('Eko Prasetyo'), 'female', couple(id('Eko Prasetyo'), laila)))
  // Hana's daughter marries Siti's grandson Alif.
  const putri = add(ops.addChild(doc, id('Hana Salsabila'), 'female'))
  add(ops.linkSpouse(doc, id('Muhammad Alif'), putri))
  const rafi = add(ops.addChild(doc, id('Muhammad Alif'), 'male', couple(id('Muhammad Alif'), putri)))
  // Rizky's grandchild Rafi marries Eko's grandchild Nadia, and they have a child.
  const nadia = add(ops.addChild(doc, salma, 'female'))
  add(ops.linkSpouse(doc, rafi, nadia))
  add(ops.addChild(doc, rafi, 'male', couple(rafi, nadia)))
  return doc
}

describe('every fold folds, even when relatives married in a loop', () => {
  const doc = fullCircleTree()

  it('folding up from anyone hides at least their parents, and never them or their children', () => {
    for (const p of Object.values(doc.people)) {
      const pu = ops.parentUnion(doc, p.id)
      if (!pu) continue
      const hidden = hiddenAbove(doc, p.id)
      for (const parent of pu.partners) expect(hidden.has(parent), `${p.name}: parent`).toBe(true)
      expect(hidden.has(p.id)).toBe(false)
      for (const u of ops.unionsOf(doc, p.id)) for (const c of u.children) expect(hidden.has(c), `${p.name}: child`).toBe(false)
    }
  })

  it('folding any couple hides at least their children, and never the couple', () => {
    for (const u of Object.values(doc.unions)) {
      if (!u.children.length) continue
      const hidden = hiddenBelow(doc, u.id)
      for (const c of u.children) expect(hidden.has(c)).toBe(true)
      for (const p of u.partners) expect(hidden.has(p)).toBe(false)
      invariantsWith(doc, new Set([u.id]))
    }
  })

  it("folding the in-laws' couple hides their children, each with their spouse, not the whole tree", () => {
    const anisa = idByName(doc, 'Anisa Rahmawati')
    const hidden = hiddenBelow(doc, ops.parentUnion(doc, anisa)!.id)
    expect(hidden.has(anisa)).toBe(true)
    expect(hidden.has(doc.rootId)).toBe(true) // Rizky goes with Anisa: spouses are one package
    expect(hidden.has(idByName(doc, 'Rizal Firmansyah'))).toBe(true)
    expect(hidden.has(idByName(doc, 'Hadi Susanto'))).toBe(false)
  })
})

describe('the simple loop: second cousins Rudi and Maya married', () => {
  // Mbah Karto & Mbah Sumi → Pak Budi (& Bu Rina) → Andi (& Dewi) → Rudi
  //                        → Bu Ani (& Pak Joko) → Sari (& Tono) → Maya;  Rudi & Maya → Bayu
  function simpleLoop() {
    const b = build('Andi')
    const { ids } = b
    b.do('budi', (d) => ops.addParent(d, ids.me, 'male'))
      .do('karto', (d) => ops.addParent(d, ids.budi, 'male'))
      .do('ani', (d) => ops.addSibling(d, ids.budi, 'female', 'younger'))
      .do('joko', (d) => ops.addSpouse(d, ids.ani))
      .do('sari', (d) => ops.addChild(d, ids.ani, 'female', b.union('ani', 'joko').id))
      .do('tono', (d) => ops.addSpouse(d, ids.sari))
      .do('maya', (d) => ops.addChild(d, ids.sari, 'female', b.union('sari', 'tono').id))
      .do('dewi', (d) => ops.addSpouse(d, ids.me))
      .do('rudi', (d) => ops.addChild(d, ids.me, 'male', b.union('me', 'dewi').id))
      .do(null, (d) => ops.linkSpouse(d, ids.rudi, ids.maya))
      .do('bayu', (d) => ops.addChild(d, ids.rudi, 'male', b.union('rudi', 'maya').id))
    return b
  }
  const named = (b: ReturnType<typeof simpleLoop>, s: Set<string>) =>
    Object.entries(b.ids).filter(([, id]) => s.has(id)).map(([k]) => k).sort()

  it("folding up from Maya hides only her parents; Bu Ani is still Rudi's family, with Pak Joko", () => {
    const b = simpleLoop()
    expect(named(b, hiddenAbove(b.doc, b.ids.maya))).toEqual(['sari', 'tono'])
  })

  it('folding Bu Ani & Pak Joko down leaves the same view: Maya stays with Rudi, without her line up', () => {
    const b = simpleLoop()
    expect(named(b, hiddenBelow(b.doc, b.union('ani', 'joko').id))).toEqual(['sari', 'tono'])
  })

  it('works the same from the other side', () => {
    const b = simpleLoop()
    expect(named(b, hiddenAbove(b.doc, b.ids.rudi))).toEqual(['dewi', 'me'])
    expect(named(b, hiddenBelow(b.doc, ops.parentUnion(b.doc, b.ids.me)!.id))).toEqual(['dewi', 'me'])
  })

  it('a folded couple\'s child goes with their spouse', () => {
    const b = simpleLoop()
    expect(named(b, hiddenBelow(b.doc, b.union('sari', 'tono').id))).toEqual(['bayu', 'maya', 'rudi'])
  })
})

describe('a wife with her own family', () => {
  it('sits beside her own siblings, under her parents (Anisa next to Rizal)', () => {
    const doc = indonesianTree()
    const l = invariants(doc)
    const at = pos(l)
    const [anisa, rizal] = ['Anisa Rahmawati', 'Rizal Firmansyah'].map((n) => at[idByName(doc, n)])
    expect(Math.abs(anisa.x - rizal.x)).toBe(CARD.w + 2 * GRID)
    // Her husband Rizky's sisters and brother stay together, with nobody from her family between.
    const rizkySide = ['Ratna Sari', 'Rizky Pratama', 'Dinda Ayu Lestari', 'Dimas Arya Saputra'].map((n) => at[idByName(doc, n)].x)
    expect(anisa.x > Math.max(...rizkySide) || anisa.x < Math.min(...rizkySide)).toBe(true)
  })
})

describe('rows with a fold', () => {
  it('puts a couple on one row when the link that made them two rows is folded away', () => {
    // Ali (the Prophet's cousin) married Fatimah (the Prophet's daughter): two rows, one generation apart.
    // al-Abbas (the Prophet's uncle) married Lubabah, sister of the Prophet's wife Maymunah: also two rows.
    const doc = prophetTree()
    const y = (l: Layout, n: string) => pos(l)[idByName(doc, n)].y
    const all = layout(doc)
    expect(y(all, 'Fatimah al-Zahra')).toBeGreaterThan(y(all, 'Ali ibn Abi Talib'))
    expect(y(all, 'Lubabah bint al-Harith (Umm al-Fadl)')).toBeGreaterThan(y(all, 'al-Abbas ibn Abd al-Muttalib'))

    // Fold Abdullah & Aminah: the Prophet's branch (and his wife Maymunah) are hidden.
    const abdullah = ops.parentUnion(doc, idByName(doc, 'Muhammad ﷺ'))!.id
    const folded = invariantsWith(doc, new Set([abdullah]))
    expect(y(folded, 'Fatimah al-Zahra')).toBe(y(folded, 'Ali ibn Abi Talib'))
    expect(y(folded, 'Lubabah bint al-Harith (Umm al-Fadl)')).toBe(y(folded, 'al-Abbas ibn Abd al-Muttalib'))
    // Everyone else keeps their row (by row number: rows can get taller or shorter with fewer lines).
    const rowOf = (l: Layout, n: string) => [...new Set(l.people.map((p) => p.y))].sort((a, b) => a - b).indexOf(y(l, n))
    for (const n of ['Abu Talib', 'al-Abbas ibn Abd al-Muttalib', 'Ali ibn Abi Talib', 'Abd al-Muttalib'])
      expect(rowOf(folded, n), n).toBe(rowOf(all, n))
  })
})
