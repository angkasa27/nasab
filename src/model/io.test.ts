import { describe, expect, it } from 'vitest'
import { parseTree } from './io'
import { family } from './fixtures'
import * as ops from './ops'
import example from '../../examples/prophet-muhammad-family.json'

describe('parseTree', () => {
  it('round-trips an exported tree', () => {
    const { doc } = family()
    expect(parseTree(JSON.stringify(doc))).toEqual(doc)
  })

  it('rejects things that are not a tree', () => {
    for (const bad of ['', 'not json', '42', 'null', '{}', '{"people":{},"unions":{}}', '{"people":[],"unions":{},"rootId":"x"}'])
      expect(parseTree(bad)).toBeNull()
    const { doc } = family()
    const broken = structuredClone(doc)
    Object.values(broken.unions)[0].partners[0] = 'missing'
    expect(parseTree(JSON.stringify(broken))).toBeNull()
  })

  it('loads the bundled example', () => {
    expect(parseTree(JSON.stringify(example))).not.toBeNull()
  })

  it('rejects people with bad names or dates', () => {
    const { doc } = family()
    const id = doc.rootId
    for (const patch of [{ name: 42 }, { birth: { year: -5 } }, { death: { year: 1950, month: 13 } }, { birth: '1950' }, { deceased: 'yes' }]) {
      const bad = structuredClone(doc)
      Object.assign(bad.people[id], patch)
      expect(parseTree(JSON.stringify(bad)), JSON.stringify(patch)).toBeNull()
    }
  })

  it('rejects files that would crash or freeze the app', () => {
    const { doc, ids } = family()
    const cases: Record<string, (d: typeof doc) => void> = {
      'union without order': (d) => delete (Object.values(d.unions)[0] as Partial<(typeof d.unions)[string]>).order,
      'bad status': (d) => ((Object.values(d.unions)[0] as { status: string }).status = 'x'),
      'id not matching key': (d) => (d.people[ids.son].id = 'other'),
      'partners not [male, female]': (d) => (Object.values(d.unions)[0].partners.reverse()),
      'own ancestor (endless loop)': (d) => ops.parentUnion(d, ids.son) && ops.parentUnion(d, ids.father)!.children.push(ids.son),
      'person cut off from the root': (d) => (d.people.lonely = { ...d.people[ids.son], id: 'lonely' }),
    }
    for (const [name, breakIt] of Object.entries(cases)) {
      const bad = structuredClone(doc)
      breakIt(bad)
      expect(parseTree(JSON.stringify(bad)), name).toBeNull()
    }
  })

  it('loads saves made before rootId, muslim and consummated existed', () => {
    const { doc } = family()
    const old = JSON.parse(JSON.stringify(doc))
    old.meId = old.rootId
    delete old.rootId
    for (const p of Object.values(old.people) as Record<string, unknown>[]) delete p.muslim
    const parsed = parseTree(JSON.stringify(old))!
    expect(parsed.rootId).toBe(doc.rootId)
    expect(Object.values(parsed.people).every((p) => p.muslim)).toBe(true)
  })
})
