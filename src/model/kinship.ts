import type { Gender, Person, TreeDoc } from './types'
import { parentUnion, partnerOf, unionsOf } from './ops'

/** One step from a person: P = to a parent, C = to a child, S = to a spouse. */
interface Step {
  t: 'P' | 'C' | 'S'
  via: string
  from: string
  to: string
}

/** Compressed step: B = full sibling (P then C through the same union), H = half sibling. */
interface Tok {
  s: 'P' | 'C' | 'S' | 'B' | 'H'
  from: string
  to: string
  divorced?: boolean
}

export interface Rel {
  key: string
  ctx: Gender
  params?: Record<string, string | number>
  flag?: 'ex' | 'former'
  owner?: Rel
  inner?: Rel
  /** Number of spouse steps, for "blood wins" ordering. */
  marriages: number
}

const MAX_PATHS = 12

function steps(doc: TreeDoc, id: string): Step[] {
  const out: Step[] = []
  const pu = parentUnion(doc, id)
  if (pu) for (const p of pu.partners) out.push({ t: 'P', via: pu.id, from: id, to: p })
  for (const u of unionsOf(doc, id)) {
    for (const c of u.children) out.push({ t: 'C', via: u.id, from: id, to: c })
    out.push({ t: 'S', via: u.id, from: id, to: partnerOf(u, id) })
  }
  return out
}

function compress(doc: TreeDoc, path: Step[]): Tok[] {
  const out: Tok[] = []
  for (let i = 0; i < path.length; i++) {
    const a = path[i]
    const b = path[i + 1]
    if (a.t === 'P' && b?.t === 'C') {
      out.push({ s: a.via === b.via ? 'B' : 'H', from: a.from, to: b.to })
      i++
    } else {
      out.push({ s: a.t, from: a.from, to: a.to, divorced: a.t === 'S' && doc.unions[a.via].status === 'divorced' })
    }
  }
  return out
}

/** "older" if `b` was born before `a`, by birth order (full siblings only). */
function age(a: Person, b: Person): 'older' | 'younger' | 'multiple' {
  if (a.multipleBirthGroup && a.multipleBirthGroup === b.multipleBirthGroup) return 'multiple'
  return b.birthOrder < a.birthOrder ? 'older' : 'younger'
}

function groupSize(doc: TreeDoc, p: Person) {
  return Object.values(doc.people).filter((q) => q.multipleBirthGroup === p.multipleBirthGroup).length
}

/** Blood (and in-law) label for a compressed path, or null if not covered. */
function describe(doc: TreeDoc, toks: Tok[]): Omit<Rel, 'marriages'> | null {
  const pattern = toks.map((t) => t.s).join('')
  const target = doc.people[toks.at(-1)!.to]
  const ctx = target.gender
  const r = (key: string, params?: Rel['params']) => ({ key, ctx, params })
  if (/^P+$/.test(pattern) || /^C+$/.test(pattern)) {
    const base = pattern[0] === 'P' ? 'parent' : 'child'
    const n = pattern.length
    if (n === 1) return r(base)
    if (n === 2) return r(`grand${base}`)
    return r(`great_grand${base}`, { count: n - 2 })
  }
  switch (pattern) {
    case 'B': {
      const a = age(doc.people[toks[0].from], target)
      if (a !== 'multiple') return r(`sibling_${a}`)
      const size = groupSize(doc, target)
      return r(size === 2 ? 'sibling_twin' : size === 3 ? 'sibling_triplet' : 'sibling_multiple')
    }
    case 'H':
      return r('half_sibling')
    case 'PB': {
      const a = age(doc.people[toks[0].to], target)
      return r(a === 'younger' ? 'uncle_aunt_younger' : 'uncle_aunt_older')
    }
    case 'PH':
    case 'PBS': // aunt/uncle by marriage
    case 'PHS':
      return r('uncle_aunt')
    case 'BC':
    case 'HC':
      return r('nephew_niece')
    case 'PBC':
    case 'PHC':
      return r('cousin')
    case 'S':
      return r('spouse')
    case 'SP':
      return r('parent_in_law')
    case 'SB':
    case 'SH':
    case 'BS':
    case 'HS':
      return r('sibling_in_law')
    case 'CS':
      return r('child_in_law')
    case 'PS':
      return r('step_parent')
    case 'SC':
      return r('step_child')
  }
  // Two known relationships chained: "Wife's aunt", "Son-in-law's mother", "Cousin's wife".
  // Split at a marriage the way people say it: just after it, then just before it, then anywhere.
  const cuts = [...toks.keys()].slice(1)
  const at = (k: number, s: string) => toks[k]?.s === s
  for (const k of [...cuts.filter((k) => at(k - 1, 'S')), ...cuts.filter((k) => at(k, 'S')), ...cuts.reverse()]) {
    const owner = describe(doc, toks.slice(0, k))
    const inner = owner && owner.key !== 'possessive' ? describe(doc, toks.slice(k)) : null
    if (owner && inner && inner.key !== 'possessive')
      return { key: 'possessive', ctx, owner: { ...owner, marriages: 0 }, inner: { ...inner, marriages: 0 } }
  }
  return null
}

function toRel(doc: TreeDoc, path: Step[]): Rel {
  const toks = compress(doc, path)
  const marriages = toks.filter((t) => t.s === 'S').length
  const target = doc.people[path.at(-1)!.to]
  const rel: Rel = { ...(describe(doc, toks) ?? { key: 'relative', ctx: target.gender }), marriages }
  if (toks.some((t) => t.divorced)) rel.flag = toks.length === 1 ? 'ex' : 'former'
  return rel
}

/**
 * Relationship of every person to `from` (the perspective), best first: fewest steps, then fewest
 * marriages (blood wins). Distinct alternatives at the same distance follow.
 */
export function relationships(doc: TreeDoc, from = doc.rootId): Record<string, Rel[]> {
  const paths: Record<string, Step[][]> = { [from]: [[]] }
  let frontier = [from]
  while (frontier.length) {
    const fresh: Record<string, Step[][]> = {}
    for (const id of frontier)
      for (const st of steps(doc, id)) {
        if (st.to in paths) continue
        const list = (fresh[st.to] ??= [])
        for (const p of paths[id]) if (list.length < MAX_PATHS) list.push([...p, st])
      }
    Object.assign(paths, fresh)
    frontier = Object.keys(fresh)
  }
  const out: Record<string, Rel[]> = { [from]: [{ key: 'viewpoint', ctx: doc.people[from].gender, marriages: 0 }] }
  for (const [id, list] of Object.entries(paths)) {
    if (id === from) continue
    const rels = list.map((p) => toRel(doc, p)).sort((a, b) => a.marriages - b.marriages)
    const seen = new Set<string>()
    out[id] = rels.filter((r) => {
      const k = JSON.stringify(r)
      return !seen.has(k) && seen.add(k)
    })
  }
  return out
}

type T = (key: string, opts?: Record<string, unknown>) => string

/**
 * The words for great-grandparents and great-grandchildren come from the locale, one per
 * level (great_up_1 … great_up_5, great_down_1 … great_down_5: English "Great-",
 * "Great-great-" …; Indonesian buyut, canggah … and cicit, piut …). Deeper levels repeat
 * great_first + great_more.
 */
function greats(t: T, key: string, count: unknown) {
  if (typeof count !== 'number') return {}
  const dir = key.startsWith('great_grandparent') ? 'up' : 'down'
  const word = t(`great_${dir}_${count}`, { defaultValue: '' })
  return { greats: word || t('great_first') + t('great_more').repeat(count - 1) }
}

/**
 * A relationship as text in the current language. Composed labels pass both the original and a
 * lower-case form, so each language picks its own word order and capitalisation
 * (English "{{owner}}'s {{relLower}}" → "Wife's aunt"; Indonesian "{{rel}} {{ownerLower}}" → "Tante istri").
 */
export function label(t: T, rel: Rel): string {
  const both = (name: string, text: string) => ({ [name]: text, [`${name}Lower`]: text.toLowerCase() })
  const base =
    rel.key === 'possessive'
      ? t('possessive', { ...both('owner', label(t, rel.owner!)), ...both('rel', label(t, rel.inner!)) })
      : t(rel.key, { context: rel.ctx, ...rel.params, ...greats(t, rel.key, rel.params?.count) })
  return rel.flag ? t(rel.flag, both('rel', base)) : base
}

/** The saved perspective if that person still exists, otherwise the tree root. */
export const resolvePerspective = (doc: TreeDoc, saved: string | null | undefined) =>
  saved && doc.people[saved] ? saved : doc.rootId
