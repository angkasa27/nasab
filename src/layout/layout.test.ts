import { describe, expect, it } from 'vitest'
import * as ops from '../model/ops'
import type { TreeDoc } from '../model/types'
import { build, family, idByName, indonesianTree, prophetTree } from '../model/fixtures'
import { generations } from './generations'
import { CARD, layout, type Layout } from './layout'

const centre = (l: Layout, id: string) => l.people.find((p) => p.id === id)!.x + CARD.w / 2
const pos = (l: Layout) => Object.fromEntries(l.people.map((p) => [p.id, p]))

/** Rules every layout must keep, whatever the UI looks like. */
function invariants(doc: TreeDoc) {
  const l = layout(doc)
  const at = pos(l)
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
    // A wife with her own family sits right after my sibling block.
    const lastSibling = Math.max(...[ids.bigBro, ids.me, ids.littleSis].map((id) => at[id].x))
    expect(at[ids.wife].x).toBe(lastSibling + CARD.w + 56)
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
