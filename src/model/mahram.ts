import type { TreeDoc, Union } from './types'
import { isConsummated, parentUnion, partnerOf, unionsOf } from './ops'

export const MAHRAM_STATUSES = ['mahram', 'non-mahram', 'cannot-marry-now'] as const
export type MahramStatus = (typeof MAHRAM_STATUSES)[number]
/** nasab: blood. musaharah: through a marriage. jam: can't be married together with a current wife. */
export const MAHRAM_BASES = ['nasab', 'musaharah', 'jam'] as const
export type MahramBasis = (typeof MAHRAM_BASES)[number]

export interface MahramInfo {
  status: MahramStatus
  basis: MahramBasis | null
}

const parentsOf = (doc: TreeDoc, id: string): string[] => parentUnion(doc, id)?.partners ?? []
const childrenOf = (doc: TreeDoc, id: string) => unionsOf(doc, id).flatMap((u) => u.children)

function ancestors(doc: TreeDoc, id: string): Set<string> {
  const out = new Set<string>()
  const queue = [...parentsOf(doc, id)]
  while (queue.length) {
    const p = queue.shift()!
    if (out.has(p)) continue
    out.add(p)
    queue.push(...parentsOf(doc, p))
  }
  return out
}

function descendants(doc: TreeDoc, id: string): Set<string> {
  const out = new Set<string>()
  const queue = childrenOf(doc, id)
  while (queue.length) {
    const c = queue.shift()!
    if (out.has(c)) continue
    out.add(c)
    queue.push(...childrenOf(doc, c))
  }
  return out
}

const isSpouseOf = (doc: TreeDoc, a: string, b: string) => unionsOf(doc, a).some((u) => u.partners.includes(b))

/** Blood relation that forbids marriage forever: ancestors, descendants, siblings' lines, aunts and uncles at any level. */
function nasab(doc: TreeDoc, a: string, b: string): boolean {
  const up = ancestors(doc, a)
  if (up.has(b) || descendants(doc, a).has(b)) return true
  if (parentsOf(doc, a).some((p) => descendants(doc, p).has(b))) return true // siblings (incl. half) and their descendants
  return [...up].some((anc) => childrenOf(doc, anc).includes(b)) // aunts and uncles, any level
}

/**
 * Through marriage, between a man and a woman (forever, even after divorce or death):
 * the wife's ancestors (by the akad), the wife's descendants (only ba'da dukhul),
 * an ancestor's wife (stepmother, by the akad) and a descendant's wife (by the akad).
 */
function musaharah(doc: TreeDoc, man: string, woman: string): boolean {
  for (const u of unionsOf(doc, man)) {
    const wife = partnerOf(u, man)
    if (wife === woman) continue
    if (ancestors(doc, wife).has(woman)) return true
    if (isConsummated(u) && descendants(doc, wife).has(woman)) return true
  }
  for (const a of ancestors(doc, man)) if (isSpouseOf(doc, a, woman)) return true
  for (const d of descendants(doc, man)) if (isSpouseOf(doc, d, woman)) return true
  return false
}

const sharesParent = (doc: TreeDoc, a: string, b: string) => parentsOf(doc, a).some((p) => parentsOf(doc, b).includes(p))

/**
 * Jam': a man can't be married to two women at once if they're sisters, or one is
 * the other's aunt or niece (any level). True while he is married to such a woman.
 */
function jam(doc: TreeDoc, man: string, woman: string): boolean {
  const current = (u: Union) =>
    u.status === 'married' && !doc.people[man].deceased && !doc.people[partnerOf(u, man)].deceased
  for (const u of unionsOf(doc, man).filter(current)) {
    const wife = partnerOf(u, man)
    if (wife === woman) continue
    if (sharesParent(doc, wife, woman)) return true // sisters
    const wifeUp = ancestors(doc, wife)
    if ([...wifeUp].some((a) => childrenOf(doc, a).includes(woman)) && !wifeUp.has(woman)) return true // her aunt
    const siblings = parentsOf(doc, wife).flatMap((p) => childrenOf(doc, p)).filter((s) => s !== wife)
    if (siblings.some((s) => descendants(doc, s).has(woman))) return true // her niece
  }
  return false
}

/**
 * Mahram status of everyone of the opposite gender relative to `viewer`.
 * The viewer's current spouses are left out (they're labelled "Wife"/"Husband").
 */
export function mahram(doc: TreeDoc, viewer: string): Record<string, MahramInfo> {
  const v = doc.people[viewer]
  const out: Record<string, MahramInfo> = {}
  for (const t of Object.values(doc.people)) {
    if (t.gender === v.gender) continue
    if (unionsOf(doc, viewer).some((u) => u.status === 'married' && u.partners.includes(t.id))) continue
    const [man, woman] = v.gender === 'male' ? [viewer, t.id] : [t.id, viewer]
    out[t.id] = nasab(doc, viewer, t.id)
      ? { status: 'mahram', basis: 'nasab' }
      : musaharah(doc, man, woman)
        ? { status: 'mahram', basis: 'musaharah' }
        : jam(doc, man, woman)
          ? { status: 'cannot-marry-now', basis: 'jam' }
          : { status: 'non-mahram', basis: null }
  }
  return out
}
