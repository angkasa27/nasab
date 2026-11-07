import type { TreeDoc } from './types'
import { normalize, reachable } from './ops'
import { isDateShape } from './dates'

/**
 * Validates a parsed tree (from localStorage or an imported file) and fills in
 * fields added since it was saved. Returns null for anything that isn't a tree.
 */
export function parseDoc(d: unknown): TreeDoc | null {
  const raw = d as Partial<TreeDoc> | null
  if (!raw || typeof raw !== 'object' || !raw.people || typeof raw.people !== 'object' || !raw.unions || typeof raw.unions !== 'object')
    return null
  const doc = normalize(raw as TreeDoc)
  if (typeof doc.rootId !== 'string' || !doc.people[doc.rootId]) return null
  const P = doc.people
  const ok =
    Object.entries(P).every(
      ([key, p]) =>
        p.id === key &&
        (p.gender === 'male' || p.gender === 'female') &&
        (p.name === null || typeof p.name === 'string') &&
        typeof p.deceased === 'boolean' &&
        typeof p.muslim === 'boolean' &&
        Number.isFinite(p.birthOrder) &&
        (p.multipleBirthGroup === null || typeof p.multipleBirthGroup === 'string') &&
        isDateShape(p.birth) &&
        isDateShape(p.death),
    ) &&
    Object.entries(doc.unions).every(
      ([key, u]) =>
        u.id === key &&
        Array.isArray(u.partners) &&
        u.partners.length === 2 &&
        P[u.partners[0]]?.gender === 'male' &&
        P[u.partners[1]]?.gender === 'female' &&
        (u.status === 'married' || u.status === 'divorced') &&
        typeof u.consummated === 'boolean' &&
        !!u.order && typeof u.order === 'object' &&
        Array.isArray(u.children) &&
        u.children.every((c) => P[c]),
    ) &&
    familyShapeOk(doc)
  return ok ? doc : null
}

/** Parses JSON text into a tree, or null if it isn't valid JSON or isn't a tree. */
export function parseTree(text: string): TreeDoc | null {
  try {
    return parseDoc(JSON.parse(text))
  } catch {
    return null
  }
}

/**
 * The tree's shape: each person is a child of at most one couple, nobody is their own
 * ancestor (that would loop forever), and everyone is connected to the root (deleting
 * never cuts anyone off, so a real tree always is).
 */
function familyShapeOk(doc: TreeDoc): boolean {
  const parents = new Map<string, string[]>()
  for (const u of Object.values(doc.unions))
    for (const c of u.children) {
      if (parents.has(c)) return false
      parents.set(c, u.partners)
    }
  const done = new Set<string>()
  const path = new Set<string>()
  const acyclic = (id: string): boolean => {
    if (done.has(id)) return true
    if (path.has(id)) return false
    path.add(id)
    const fine = (parents.get(id) ?? []).every(acyclic)
    path.delete(id)
    done.add(id)
    return fine
  }
  return Object.keys(doc.people).every(acyclic) && reachable(doc, doc.rootId).size === Object.keys(doc.people).length
}
