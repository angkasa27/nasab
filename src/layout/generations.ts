import type { TreeDoc } from '../model/types'
import { parentUnion, partnerOf, unionsOf } from '../model/ops'

/**
 * Row per person, relative to Me (0). Parents are −1, children +1, spouses
 * share a row. A couple from different generations keeps two rows, and their
 * children go one row below the lower partner.
 */
/** Insertion order of the Map is BFS order from Me (closest first). */
export function generations(doc: TreeDoc): Map<string, number> {
  const ids = Object.keys(doc.people)
  const pu = Object.fromEntries(ids.map((id) => [id, parentUnion(doc, id)]))
  const us = Object.fromEntries(ids.map((id) => [id, unionsOf(doc, id)]))

  // A Map, not an object: object keys that look like numbers ("80238715") lose insertion order.
  const gen = new Map([[doc.rootId, 0]])
  const queue = [doc.rootId]
  const visit = (id: string, g: number) => {
    if (gen.has(id)) return
    gen.set(id, g)
    queue.push(id)
  }
  while (queue.length) {
    const id = queue.shift()!
    const g = gen.get(id)!
    pu[id]?.partners.forEach((p) => visit(p, g - 1))
    pu[id]?.children.forEach((c) => visit(c, g))
    for (const u of us[id]) {
      visit(partnerOf(u, id), g)
      u.children.forEach((c) => visit(c, g + 1))
    }
  }

  // Children sit under the lower partner; married-in people follow their first spouse.
  for (let i = 0, changed = true; changed && i < ids.length * 2; i++) {
    changed = false
    const set = (id: string, v: number) => {
      if (gen.get(id) !== v) {
        gen.set(id, v)
        changed = true
      }
    }
    for (const u of Object.values(doc.unions)) {
      const below = Math.max(gen.get(u.partners[0])!, gen.get(u.partners[1])!) + 1
      u.children.forEach((c) => set(c, below))
    }
    for (const id of ids) if (!pu[id] && us[id].length) set(id, gen.get(partnerOf(us[id][0], id))!)
  }
  return gen
}
