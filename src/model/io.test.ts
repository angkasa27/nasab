import { describe, expect, it } from 'vitest'
import { parseTree } from './io'
import { family } from './fixtures'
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
