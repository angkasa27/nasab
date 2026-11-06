import type { TreeDoc } from './types'
import { normalize } from './ops'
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
  const ok =
    Object.values(doc.people).every(
      (p) =>
        typeof p.id === 'string' &&
        (p.gender === 'male' || p.gender === 'female') &&
        (p.name === null || typeof p.name === 'string') &&
        typeof p.deceased === 'boolean' &&
        isDateShape(p.birth) &&
        isDateShape(p.death),
    ) &&
    Object.values(doc.unions).every(
      (u) =>
        Array.isArray(u.partners) &&
        u.partners.length === 2 &&
        u.partners.every((p) => doc.people[p]) &&
        Array.isArray(u.children) &&
        u.children.every((c) => doc.people[c]),
    )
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
