import type { Gender, Person, TreeDoc, Union } from './types'
import { mahram } from './mahram'

/** On failure, `error` is an i18n key (with `params`), so the UI shows it in the user's language. */
export type Result = { doc: TreeDoc; focus?: string } | { error: string; params?: Record<string, unknown> }

const uid = () => crypto.randomUUID().slice(0, 8)
const fail = (error: string, params?: Record<string, unknown>): Result => ({ error, params })

export const opposite = (g: Gender): Gender => (g === 'male' ? 'female' : 'male')

export const isPlaceholder = (p: Person) => !p.name && !p.birth && !p.death && !p.deceased

export const parentUnion = (doc: TreeDoc, id: string) =>
  Object.values(doc.unions).find((u) => u.children.includes(id))

export const unionsOf = (doc: TreeDoc, id: string) =>
  Object.values(doc.unions)
    .filter((u) => u.partners.includes(id))
    .sort((a, b) => a.order[id] - b.order[id])

export const partnerOf = (u: Union, id: string) => (u.partners[0] === id ? u.partners[1] : u.partners[0])

const newPerson = (gender: Gender, birthOrder = 0): Person => ({
  id: uid(),
  name: null,
  gender,
  birth: null,
  death: null,
  deceased: false,
  birthOrder,
  multipleBirthGroup: null,
  muslim: true,
})

function add(doc: TreeDoc, p: Person) {
  doc.people[p.id] = p
  return p
}

function makeUnion(doc: TreeDoc, a: Person, b: Person): Union {
  const [m, f] = a.gender === 'male' ? [a, b] : [b, a]
  const next = (id: string) => Math.max(0, ...unionsOf(doc, id).map((u) => u.order[id])) + 1
  const u: Union = {
    id: uid(),
    partners: [m.id, f.id],
    status: 'married',
    consummated: true,
    order: { [m.id]: next(m.id), [f.id]: next(f.id) },
    children: [],
  }
  doc.unions[u.id] = u
  return u
}

/** Parent union of `id`, creating Unknown placeholder parents if missing. */
function ensureParents(doc: TreeDoc, id: string): Union {
  const existing = parentUnion(doc, id)
  if (existing) return existing
  const u = makeUnion(doc, add(doc, newPerson('male')), add(doc, newPerson('female')))
  u.children.push(id)
  return u
}

export function createTree(name: string | null, gender: Gender): TreeDoc {
  const me = { ...newPerson(gender), name }
  return { people: { [me.id]: me }, unions: {}, rootId: me.id }
}

/** Ensures both parents exist and focuses the requested one. */
export function addParent(doc0: TreeDoc, id: string, gender: Gender): Result {
  const doc = structuredClone(doc0)
  const u = ensureParents(doc, id)
  const parent = u.partners.find((p) => doc.people[p].gender === gender)!
  return { doc, focus: parent }
}

export function addSibling(doc0: TreeDoc, id: string, gender: Gender, where: 'older' | 'younger' | 'twin'): Result {
  const doc = structuredClone(doc0)
  const u = ensureParents(doc, id)
  const self = doc.people[id]
  const orders = u.children.map((c) => doc.people[c].birthOrder)
  let birthOrder: number
  let group: string | null = null
  if (where === 'twin') {
    birthOrder = self.birthOrder
    group = self.multipleBirthGroup ??= uid()
  } else if (where === 'older') {
    const prev = Math.max(...orders.filter((o) => o < self.birthOrder))
    birthOrder = Number.isFinite(prev) ? (prev + self.birthOrder) / 2 : self.birthOrder - 1
  } else {
    const next = Math.min(...orders.filter((o) => o > self.birthOrder))
    birthOrder = Number.isFinite(next) ? (next + self.birthOrder) / 2 : self.birthOrder + 1
  }
  const s = add(doc, { ...newPerson(gender, birthOrder), multipleBirthGroup: group })
  u.children.push(s.id)
  return { doc, focus: s.id }
}

export function addSpouse(doc0: TreeDoc, id: string): Result {
  const doc = structuredClone(doc0)
  const self = doc.people[id]
  const s = add(doc, newPerson(opposite(self.gender)))
  makeUnion(doc, self, s)
  return { doc, focus: s.id }
}

export function linkSpouse(doc0: TreeDoc, a: string, b: string): Result {
  const pa = doc0.people[a]
  const pb = doc0.people[b]
  if (!pa || !pb || a === b) return fail('errors.pickAnother')
  if (pa.gender === pb.gender) return fail('errors.spouseGender')
  if (unionsOf(doc0, a).some((u) => u.partners.includes(b))) return fail('errors.alreadySpouses')
  const ua = parentUnion(doc0, a)
  const ub = parentUnion(doc0, b)
  if (ua && ub && ua.partners.some((p) => ub.partners.includes(p))) return fail('errors.siblingsSpouses') // full or half
  if (ua?.partners.includes(b) || ub?.partners.includes(a)) return fail('errors.parentChildSpouses')
  const doc = structuredClone(doc0)
  makeUnion(doc, doc.people[a], doc.people[b])
  return { doc, focus: b }
}

/** Adds a child to `unionId`, or to a new union with an Unknown spouse if the person has none. */
export function addChild(doc0: TreeDoc, id: string, gender: Gender, unionId?: string): Result {
  const doc = structuredClone(doc0)
  let u = unionId ? doc.unions[unionId] : unionsOf(doc, id)[0]
  if (!u) u = makeUnion(doc, doc.people[id], add(doc, newPerson(opposite(doc.people[id].gender))))
  const birthOrder = Math.max(0, ...u.children.map((c) => doc.people[c].birthOrder)) + 1
  const c = add(doc, newPerson(gender, birthOrder))
  u.children.push(c.id)
  return { doc, focus: c.id }
}

export function editPerson(
  doc0: TreeDoc,
  id: string,
  patch: Partial<Pick<Person, 'name' | 'birth' | 'death' | 'deceased' | 'muslim'>>,
): Result {
  const doc = structuredClone(doc0)
  Object.assign(doc.people[id], patch)
  return { doc }
}

export const clearDetails = (doc: TreeDoc, id: string) =>
  editPerson(doc, id, { name: null, birth: null, death: null, deceased: false, muslim: true })

/** Only for someone without a spouse or children: a couple needs a man and a woman. */
export function setGender(doc0: TreeDoc, id: string, gender: Gender): Result {
  if (unionsOf(doc0, id).length) return fail('errors.genderLocked')
  const doc = structuredClone(doc0)
  doc.people[id].gender = gender
  return { doc }
}

/** The tree root anchors the layout (its father's line on the left). Labels follow the perspective instead. */
export function setRoot(doc0: TreeDoc, id: string): Result {
  return { doc: { ...structuredClone(doc0), rootId: id } }
}

export function editUnion(doc0: TreeDoc, unionId: string, patch: Partial<Pick<Union, 'status' | 'consummated'>>): Result {
  const doc = structuredClone(doc0)
  Object.assign(doc.unions[unionId], patch)
  return { doc }
}

/** Fills fields added after a tree was saved, so older saves and imports keep working. */
export function normalize(doc: TreeDoc): TreeDoc {
  const old = doc as TreeDoc & { meId?: string }
  if (old.meId && !doc.rootId) doc.rootId = old.meId
  delete old.meId
  for (const p of Object.values(doc.people)) {
    p.muslim ??= true
    p.multipleBirthGroup ??= null
  }
  for (const u of Object.values(doc.unions)) u.consummated ??= true
  return doc
}

/** Dukhul: the stored flag, or implied once the couple has children. */
export const isConsummated = (u: Union) => u.consummated || u.children.length > 0

/** Everyone connected to `start` through unions (partners and children). */
export function reachable(doc: TreeDoc, start: string): Set<string> {
  const byPerson: Record<string, Union[]> = {}
  for (const u of Object.values(doc.unions))
    for (const p of [...u.partners, ...u.children]) (byPerson[p] ??= []).push(u)
  const seen = new Set([start])
  const queue = [start]
  while (queue.length) {
    for (const u of byPerson[queue.shift()!] ?? [])
      for (const p of [...u.partners, ...u.children])
        if (!seen.has(p) && doc.people[p]) {
          seen.add(p)
          queue.push(p)
        }
  }
  return seen
}

export function deletePerson(doc0: TreeDoc, id: string): Result {
  if (id === doc0.rootId) return fail('errors.deleteRoot')
  const doc = structuredClone(doc0)
  const gender = doc.people[id].gender
  delete doc.people[id]
  for (const u of Object.values(doc.unions)) {
    u.children = u.children.filter((c) => c !== id)
    if (!u.partners.includes(id)) continue
    if (u.children.length === 0) {
      delete doc.unions[u.id]
    } else {
      // Children keep their parent slot: the deleted partner becomes Unknown.
      const ph = add(doc, newPerson(gender))
      u.partners = u.partners.map((p) => (p === id ? ph.id : p)) as Union['partners']
      u.order[ph.id] = 1
      delete u.order[id]
    }
  }
  const reach = reachable(doc, doc.rootId)
  const lost = Object.values(doc.people).filter((p) => !reach.has(p.id))
  const real = lost.filter((p) => !isPlaceholder(p))
  if (real.length)
    return fail('errors.cutOff', { count: real.length })
  for (const p of lost) delete doc.people[p.id]
  for (const u of Object.values(doc.unions))
    if (!u.partners.every((p) => doc.people[p])) delete doc.unions[u.id]
  return { doc }
}

/** People who can be linked to `id` as a spouse: opposite gender, not already their spouse, not their mahram. */
export function linkCandidates(doc: TreeDoc, id: string): Person[] {
  const m = mahram(doc, id) // everyone of the opposite gender except current spouses
  return Object.values(doc.people).filter((q) => m[q.id] && m[q.id].status !== 'mahram' && !unionsOf(doc, id).some((u) => u.partners.includes(q.id)))
}

/**
 * A full sibling whose known birth year contradicts the birth order with `id`
 * (birth order is the source of truth; this is only a warning). Null if none.
 */
export function birthOrderClash(doc: TreeDoc, id: string): Person | null {
  const person = doc.people[id]
  const u = parentUnion(doc, id)
  if (!u || !person.birth) return null
  return (
    u.children
      .map((c) => doc.people[c])
      .find(
        (s) =>
          s.id !== id &&
          !!s.birth &&
          ((s.birthOrder < person.birthOrder && s.birth.year > person.birth!.year) ||
            (s.birthOrder > person.birthOrder && s.birth.year < person.birth!.year)),
      ) ?? null
  )
}

