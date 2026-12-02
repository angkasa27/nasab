/**
 * Faraid (Islamic inheritance), Syafi'i school. Pure: tree in, shares out.
 *
 * Order of work, as in the textbooks:
 *   who is alive at the death → which relatives exist → fixed shares (furudh)
 *   with blocking (hajb) → residue to the nearest 'ashabah → 'awl or radd →
 *   dzawil arham (when there is no regular heir) → baitul mal.
 *
 * Special cases: umariyyatain, musyarakah, grandfather with siblings
 * (muqasamah, mu'addah, akdariyyah).
 */
import type { PartialDate, TreeDoc } from './types'
import { isPlaceholder, parentUnion, partnerOf, unionsOf } from './ops'
import { type Q, ONE, ZERO, add, cmp, div, eq, lcm, max, mul, q, sub, sum } from './fraction'

export const ROLES = [
  'husband',
  'wife',
  'father',
  'mother',
  'grandfather',
  'grandmother',
  'son',
  'daughter',
  'grandson',
  'granddaughter',
  'fullBrother',
  'fullSister',
  'paternalBrother',
  'paternalSister',
  'maternalSibling',
  'agnate',
  'arham',
] as const
export type Role = (typeof ROLES)[number]

export const BASES = ['fard', 'ashabah', 'fard+ashabah', 'radd', 'musyarakah', 'arham', 'pengganti'] as const
export type Basis = (typeof BASES)[number]
export const NOTES = [
  'umariyyatain',
  'musyarakah',
  'akdariyyah',
  'muadah',
  'grandfatherSiblings',
  'awl',
  'radd',
  'arham',
  'baitulMal',
  // KHI
  'raddSpouse',
  'childBlocksSiblings',
  'pengganti',
  'penggantiCap',
] as const
export type Note = (typeof NOTES)[number]

/**
 * syafii: classical Syafi'i faraid.
 * khi: Kompilasi Hukum Islam as applied by Indonesian religious courts, as overrides on Syafi'i:
 *   - Art. 193: radd also goes to the spouse.
 *   - MA decision 86 K/AG/1994: any child (son or daughter) blocks the deceased's siblings and
 *     other collateral relatives (walad in QS 4:176 read as covering daughters).
 *   - Art. 185: a child who died before the deceased is replaced by their own children
 *     (grandchildren only, per the Supreme Court); a substitute gets at most what the largest-share
 *     living child gets, any excess going back to the living children.
 *   - Art. 177 with SEMA 2/1994 (father's ⅓ only with a husband and mother) gives the same result
 *     as Syafi'i, so needs no override. Anything KHI doesn't regulate follows Syafi'i.
 */
export type Madhhab = 'syafii' | 'khi'

export interface Heir {
  id: string
  role: Role
  share: Q
  basis: Basis
}
export const BLOCK_REASONS = ['blocked', 'not-muslim', 'nothing-left', 'arham'] as const
export interface Blocked {
  id: string
  role: Role
  /** blocked: hajb by `by`. nothing-left: a residuary heir with no residue. */
  reason: (typeof BLOCK_REASONS)[number]
  by?: string
}
export interface WarisResult {
  heirs: Heir[]
  blocked: Blocked[]
  /** Unknown placeholder people who would inherit if they're alive: name them or mark them deceased. */
  skipped: string[]
  /** People whose death order can't be told from dates and who would inherit if they outlived the deceased. */
  questions: string[]
  steps: { base: number; awlTo?: number; notes: Note[] }
  /** Left with no heir at all. */
  baitulMal: Q
  error?: 'deceased-not-muslim'
}
/** For each question: did that person die before or after the deceased? "unknown" = died together. */
export type Answers = Record<string, 'before' | 'after' | 'unknown'>

/** Compares partial dates; null when they can't settle the order (or it's the same day). */
function compareDates(a: PartialDate, b: PartialDate): number | null {
  if (a.year !== b.year) return a.year - b.year
  if (a.month == null || b.month == null) return null
  if (a.month !== b.month) return a.month - b.month
  if (a.day == null || b.day == null) return null
  return a.day - b.day || null
}

export function waris(doc: TreeDoc, deceasedId: string, answers: Answers = {}, madhhab: Madhhab = 'syafii'): WarisResult {
  const P = doc.people
  const dead = P[deceasedId]
  if (!dead.muslim)
    return { heirs: [], blocked: [], skipped: [], questions: [], steps: { base: 1, notes: [] }, baitulMal: ONE, error: 'deceased-not-muslim' }

  /** alive / dead at the moment of death; ask = dates can't tell; skip = Unknown placeholder. */
  const status = (id: string): 'alive' | 'dead' | 'ask' | 'skip' => {
    const x = P[id]
    if (id === deceasedId) return 'dead'
    if (isPlaceholder(x)) return 'skip'
    if (!dead.deceased) return x.deceased ? 'dead' : 'alive' // "If X died today"
    if (!x.deceased) return 'alive'
    const a = answers[id]
    if (a) return a === 'after' ? 'alive' : 'dead'
    const c = x.death && dead.death ? compareDates(x.death, dead.death) : null
    return c === null ? 'ask' : c > 0 ? 'alive' : 'dead'
  }
  const eligible = (id: string) => status(id) === 'alive' && P[id].muslim
  const khi = madhhab === 'khi'
  const run = (el: (id: string) => boolean) => (khi ? withPengganti(doc, deceasedId, el, status) : core(doc, deceasedId, el, true, false))
  const result = run(eligible)

  // Only mention someone (a question, a skipped Unknown, a non-Muslim) if they would inherit otherwise.
  const wouldInherit = (id: string) => run((x) => x === id || eligible(x)).heirs.some((h) => h.id === id && cmp(h.share, ZERO) > 0)
  const ids = Object.keys(P)
  const questions = ids.filter((id) => status(id) === 'ask' && wouldInherit(id))
  const skipped = ids.filter((id) => status(id) === 'skip' && wouldInherit(id))
  const notMuslim = ids.filter((id) => status(id) === 'alive' && !P[id].muslim && wouldInherit(id))

  // No regular heir besides the spouse → dzawil arham, through the heir they come through (tanzil).
  const notes = result.notes
  let heirs = result.heirs
  let baitulMal = result.left
  const regular = heirs.filter((h) => h.role !== 'husband' && h.role !== 'wife')
  if (!regular.length && cmp(baitulMal, ZERO) > 0) {
    const arham = dzawilArham(doc, deceasedId, eligible)
    if (arham.length) {
      notes.push('arham')
      const totalW = sum(arham.map((a) => a.weight))
      heirs = [...heirs, ...arham.map((a) => ({ id: a.id, role: 'arham' as const, share: mul(baitulMal, div(a.weight, totalW)), basis: 'arham' as const }))]
      baitulMal = ZERO
    }
  }
  if (cmp(baitulMal, ZERO) > 0) notes.push('baitulMal')
  // With a regular heir, the dzawil arham who'd stand in otherwise are listed as not inheriting, so they
  // show like everyone else who doesn't (they'd have no badge at all).
  const listed = new Set([...heirs.map((h) => h.id), ...result.blocked.map((b) => b.id), ...notMuslim])
  const arhamOut = regular.length ? dzawilArham(doc, deceasedId, eligible).filter((a) => !listed.has(a.id)) : []

  return {
    heirs,
    blocked: [
      ...notMuslim.map((id) => ({ id, role: result.roleOf(id), reason: 'not-muslim' as const })),
      ...result.blocked,
      ...arhamOut.map((a) => ({ id: a.id, role: 'arham' as const, reason: 'arham' as const })),
    ],
    skipped,
    questions,
    steps: { base: result.base, awlTo: result.awlTo, notes: [...new Set(notes)] },
    baitulMal,
  }
}

interface Core {
  heirs: Heir[]
  blocked: Blocked[]
  notes: Note[]
  base: number
  awlTo?: number
  /** Not given to anyone (goes to dzawil arham, else baitul mal). */
  left: Q
  roleOf: (id: string) => Role
}

type Group = { ids: string[]; weight: (id: string) => number; role: (id: string) => Role }

/**
 * The regular heirs. `eligible` says who is alive, Muslim and present; the
 * dzawil arham step reuses this with "principals" standing in as heirs.
 */
function core(doc: TreeDoc, D: string, eligible: (id: string) => boolean, withSpouse: boolean, khi: boolean): Core {
  const P = doc.people
  const father = (id: string) => parentUnion(doc, id)?.partners[0] ?? null
  const mother = (id: string) => parentUnion(doc, id)?.partners[1] ?? null
  const kids = (id: string) => unionsOf(doc, id).flatMap((u) => u.children)
  const male = (id: string) => P[id].gender === 'male'
  const twoToOne = (id: string) => (male(id) ? 2 : 1)

  const fard = new Map<string, { share: Q; role: Role }>()
  const blocked: Blocked[] = []
  const notes: Note[] = []
  const roles = new Map<string, Role>()
  const give = (ids: string[], total: Q, role: Role) => {
    for (const id of ids) {
      fard.set(id, { share: add(fard.get(id)?.share ?? ZERO, div(total, q(ids.length))), role })
      roles.set(id, role)
    }
  }
  const block = (ids: string[], role: (id: string) => Role, by?: string, reason: Blocked['reason'] = 'blocked') => {
    for (const id of ids) {
      roles.set(id, role(id))
      blocked.push({ id, role: role(id), reason, by })
    }
  }

  // ── Relatives ──────────────────────────────────────────────────────────
  // Agnatic descendants: children, then children of sons only, level by level.
  const maleAt: string[][] = [[]]
  const femAt: string[][] = [[]]
  for (let line = [D]; line.length; ) {
    const next: string[] = []
    const ms: string[] = []
    const fs: string[] = []
    for (const id of line)
      for (const c of kids(id)) {
        if (male(c)) next.push(c)
        if (eligible(c)) (male(c) ? ms : fs).push(c)
      }
    maleAt.push(ms)
    femAt.push(fs)
    line = next
  }
  const descRole = (level: number) => (id: string): Role =>
    level === 1 ? (male(id) ? 'son' : 'daughter') : male(id) ? 'grandson' : 'granddaughter'
  const anyMaleDesc = maleAt.some((l) => l.length)
  const anyFemDesc = femAt.some((l) => l.length)
  const farWarith = anyMaleDesc || anyFemDesc
  const firstMaleDesc = maleAt.flat()[0]
  const firstDesc = firstMaleDesc ?? femAt.flat()[0]

  const f = father(D)
  const m = mother(D)
  const hasFather = !!f && eligible(f)
  const hasMother = !!m && eligible(m)
  // Nearest eligible grandfather on the father's line; he inherits only when the father doesn't.
  let nearestG: string | null = null
  for (let a = f ? father(f) : null; a && !nearestG; a = father(a)) if (eligible(a)) nearestG = a
  const g = hasFather ? null : nearestG

  const pu = parentUnion(doc, D)
  const fullSibs = (pu?.children ?? []).filter((c) => c !== D)
  const otherKids = (parent: string | null) =>
    parent ? unionsOf(doc, parent).filter((u) => u.id !== pu?.id).flatMap((u) => u.children) : []
  const paternalSibs = otherKids(f)
  const el = (ids: string[]) => ids.filter(eligible)
  const fullB = el(fullSibs).filter(male)
  const fullS = el(fullSibs).filter((x) => !male(x))
  const patB = el(paternalSibs).filter(male)
  const patS = el(paternalSibs).filter((x) => !male(x))
  const matSibs = el(otherKids(m))
  const allFullPat = [...fullB, ...fullS, ...patB, ...patS]
  const siblingCount = allFullPat.length + matSibs.length
  const sibRole = (id: string): Role =>
    fullSibs.includes(id) ? (male(id) ? 'fullBrother' : 'fullSister') : male(id) ? 'paternalBrother' : 'paternalSister'
  // KHI (MA 86 K/AG/1994): any child, son or daughter, blocks siblings and other collaterals.
  const childBlocks = khi ? (maleAt[1]?.[0] ?? femAt[1]?.[0]) : undefined
  const grandfatherWithSiblings = !!g && !anyMaleDesc && !childBlocks && allFullPat.length > 0

  const spouses = withSpouse
    ? unionsOf(doc, D)
        .filter((u) => u.status === 'married')
        .map((u) => partnerOf(u, D))
        .filter(eligible)
    : []
  const husband = male(D) ? [] : spouses
  const wives = male(D) ? spouses : []

  // ── Fixed shares (furudh) and blocking (hajb) ──────────────────────────
  if (husband.length) give(husband, farWarith ? q(1, 4) : q(1, 2), 'husband')
  if (wives.length) give(wives, farWarith ? q(1, 8) : q(1, 4), 'wife')
  const spouseTotal = sum(spouses.map((s) => fard.get(s)!.share))

  // Descendants, level by level: daughters ½ / ⅔; a son's daughter completes ⅔ with ⅙ (takmilah);
  // a male at a level makes the females at that level — and blocked ones above — residuary with him.
  let descGroup: string[] = []
  let taken = 0 // 0 nothing, 1 = ½ taken by one female, 2 = ⅔ taken
  const waiting: string[] = []
  for (let level = 1; level < maleAt.length; level++) {
    const ms = maleAt[level]
    const fs = femAt[level]
    const role = descRole(level)
    if (ms.length) {
      descGroup = [...ms, ...fs, ...waiting]
      for (const id of [...ms, ...fs]) roles.set(id, role(id))
      for (let lower = level + 1; lower < maleAt.length; lower++) block([...maleAt[lower], ...femAt[lower]], descRole(lower), ms[0])
      waiting.length = 0
      break
    }
    if (!fs.length) continue
    if (taken === 0) {
      give(fs, fs.length > 1 ? q(2, 3) : q(1, 2), role(fs[0]))
      taken = fs.length > 1 ? 2 : 1
    } else if (taken === 1) {
      give(fs, q(1, 6), role(fs[0]))
      taken = 2
    } else {
      for (const id of fs) roles.set(id, role(id))
      waiting.push(...fs)
    }
  }
  block(waiting, (id) => roles.get(id)!, femAt.flat()[0])

  // Father / grandfather: ⅙ with descendants; also the residue when the descendants are only female.
  const ascendant = hasFather ? f! : g
  const ascRole: Role = hasFather ? 'father' : 'grandfather'
  if (nearestG && hasFather) block([nearestG], () => 'grandfather', f!)
  if (ascendant) {
    roles.set(ascendant, ascRole)
    if (farWarith && !grandfatherWithSiblings) give([ascendant], q(1, 6), ascRole)
  }

  // Mother: ⅙ with descendants or 2+ siblings; else ⅓ — of what's left after the spouse when she
  // is with the father and a spouse (umariyyatain).
  if (hasMother) {
    if (farWarith || siblingCount >= 2) give([m!], q(1, 6), 'mother')
    else if (hasFather && spouses.length) {
      notes.push('umariyyatain')
      give([m!], mul(q(1, 3), sub(ONE, spouseTotal)), 'mother')
    } else give([m!], q(1, 3), 'mother')
  }

  // True grandmothers (going up, no male after a female). The mother blocks all of them; a male
  // ascendant blocks those above him; a nearer maternal one blocks a farther paternal one.
  type Gm = { id: string; dist: number; side: 'm' | 'f'; via: string[] }
  // When the parents are related, one grandmother is reached by two paths: keep her nearest
  // (on a tie, the maternal path, which no male ascendant can block).
  const nearest = new Map<string, Gm>()
  const up = (id: string, path: string, via: string[]) => {
    const u = parentUnion(doc, id)
    if (!u) return
    const [pf, pm] = u.partners
    const mp = path + 'M'
    if (mp.length >= 2 && eligible(pm)) {
      const x: Gm = { id: pm, dist: mp.length, side: mp[0] === 'M' ? 'm' : 'f', via }
      const seen = nearest.get(pm)
      if (!seen || x.dist < seen.dist || (x.dist === seen.dist && x.side === 'm')) nearest.set(pm, x)
    }
    up(pm, mp, via)
    if (!path.endsWith('M')) up(pf, path + 'F', [...via, pf])
  }
  up(D, '', [])
  const gms = [...nearest.values()]
  if (gms.length) {
    if (hasMother) block(gms.map((x) => x.id), () => 'grandmother', m!)
    else {
      const free = gms.filter((x) => {
        const blocker = x.via.find(eligible)
        if (blocker) block([x.id], () => 'grandmother', blocker)
        return !blocker
      })
      const minM = Math.min(...free.filter((x) => x.side === 'm').map((x) => x.dist))
      const minF = Math.min(...free.filter((x) => x.side === 'f').map((x) => x.dist))
      const winners = free.filter((x) => (x.side === 'm' ? x.dist === minM : x.dist === minF && !(minM < minF)))
      block(free.filter((x) => !winners.includes(x)).map((x) => x.id), () => 'grandmother', winners[0]?.id)
      if (winners.length) give(winners.map((x) => x.id), q(1, 6), 'grandmother')
    }
  }

  // Maternal siblings: ⅙ alone, ⅓ shared equally; blocked by any descendant heir or a male ascendant.
  if (matSibs.length) {
    const by = firstDesc ?? ascendant
    if (by) block(matSibs, () => 'maternalSibling', by)
    else give(matSibs, matSibs.length > 1 ? q(1, 3) : q(1, 6), 'maternalSibling')
  }

  // ── Full and paternal siblings ─────────────────────────────────────────
  let sibGroup: Group | null = null
  const sibBlocker = firstMaleDesc ?? childBlocks ?? (hasFather ? f! : undefined)
  if (childBlocks && !firstMaleDesc && allFullPat.length) notes.push('childBlocksSiblings')
  if (allFullPat.length && sibBlocker) block(allFullPat, sibRole, sibBlocker)
  else if (allFullPat.length && !grandfatherWithSiblings) {
    for (const id of allFullPat) roles.set(id, sibRole(id))
    if (fullB.length) sibGroup = { ids: [...fullB, ...fullS], weight: twoToOne, role: sibRole }
    else if (fullS.length && anyFemDesc) sibGroup = { ids: fullS, weight: () => 1, role: sibRole } // ma'al ghayr
    else if (fullS.length) give(fullS, fullS.length > 1 ? q(2, 3) : q(1, 2), 'fullSister')

    const patBy = fullB[0] ?? (fullS.length && anyFemDesc ? fullS[0] : undefined) // a full sister with daughters acts like a brother
    const pat = [...patB, ...patS]
    if (pat.length && patBy) block(pat, sibRole, patBy)
    else if (patB.length) sibGroup ??= { ids: pat, weight: twoToOne, role: sibRole }
    else if (patS.length) {
      if (fullS.length > 1) block(patS, sibRole, fullS[0])
      else if (fullS.length === 1) give(patS, q(1, 6), 'paternalSister')
      else if (anyFemDesc) sibGroup = { ids: patS, weight: () => 1, role: sibRole }
      else give(patS, patS.length > 1 ? q(2, 3) : q(1, 2), 'paternalSister')
    }
  }

  // ── Grandfather with full/paternal siblings (Zayd ibn Thabit's method) ──
  const extra = new Map<string, { share: Q; role: Role; basis: Basis }>()
  const fardTotal = () => sum([...fard.values()].map((v) => v.share))
  if (grandfatherWithSiblings) {
    notes.push('grandfatherSiblings')
    for (const id of allFullPat) roles.set(id, sibRole(id))
    const others = fardTotal() // spouse, mother/grandmother, daughters (maternal siblings are blocked by him)
    const R = sub(ONE, others)
    const units = 2 + allFullPat.reduce((n, id) => n + twoToOne(id), 0)
    const muq = div(mul(R, q(2)), q(units))
    if (husband.length && hasMother && !farWarith && allFullPat.length === 1 && !male(allFullPat[0])) {
      // Akdariyyah: husband ½, mother ⅓, grandfather ⅙, sister ½ → 'awl from 6 to 9; then the
      // grandfather and the sister pool their 4/9 and split it 2:1 (base 27).
      notes.push('akdariyyah', 'awl')
      fard.clear()
      give(husband, q(9, 27), 'husband')
      give([m!], q(6, 27), 'mother')
      extra.set(g!, { share: q(8, 27), role: 'grandfather', basis: 'fard' })
      extra.set(allFullPat[0], { share: q(4, 27), role: sibRole(allFullPat[0]), basis: 'fard' })
    } else {
      const gShare = eq(others, ZERO) ? max(muq, q(1, 3)) : cmp(R, q(1, 6)) <= 0 ? q(1, 6) : max(muq, div(R, q(3)), q(1, 6))
      extra.set(g!, { share: gShare, role: 'grandfather', basis: eq(gShare, muq) ? 'ashabah' : 'fard' })
      const portion = cmp(R, gShare) > 0 ? sub(R, gShare) : ZERO
      const split = (ids: string[], amount: Q) => {
        const w = ids.reduce((n, id) => n + twoToOne(id), 0)
        for (const id of ids) extra.set(id, { share: mul(amount, q(twoToOne(id), w)), role: sibRole(id), basis: 'ashabah' })
      }
      const pat = [...patB, ...patS]
      if (eq(portion, ZERO)) block(allFullPat, sibRole, g!, 'nothing-left')
      else if (fullB.length) {
        // Mu'addah: paternal siblings were counted against the grandfather, then give way to full brothers.
        split([...fullB, ...fullS], portion)
        if (pat.length) {
          notes.push('muadah')
          block(pat, sibRole, fullB[0])
        }
      } else if (fullS.length && pat.length) {
        notes.push('muadah')
        const cap = fullS.length > 1 ? q(2, 3) : q(1, 2)
        const toFull = cmp(portion, cap) < 0 ? portion : cap
        split(fullS, toFull)
        const rest = sub(portion, toFull)
        if (cmp(rest, ZERO) > 0) split(pat, rest)
        else block(pat, sibRole, fullS[0], 'nothing-left')
      } else split(allFullPat, portion)
    }
  }

  // ── Residue ('ashabah) ─────────────────────────────────────────────────
  // Further male agnates, nearest first: nephews, then uncles, then cousins … (degree, then full over half).
  const agnates: { id: string; k: number; degree: number; full: boolean }[] = []
  for (let k = 1, below = D, top = f; top; k++, below = top, top = father(top)) {
    const ownLine = parentUnion(doc, below)
    for (const s of kids(top).filter((c) => c !== below && male(c))) {
      const full = !!ownLine?.children.includes(s)
      for (let line = [s], degree = 0; line.length; degree++) {
        if (!(k === 1 && degree === 0)) for (const id of line) if (eligible(id)) agnates.push({ id, k, degree, full })
        line = line.flatMap((x) => kids(x).filter(male))
      }
    }
  }
  agnates.sort((a, b) => a.k - b.k || a.degree - b.degree || Number(b.full) - Number(a.full))

  let residuary: Group | null = null
  if (descGroup.length) residuary = { ids: descGroup, weight: twoToOne, role: (id) => roles.get(id)! }
  else if (ascendant && !grandfatherWithSiblings) residuary = { ids: [ascendant], weight: () => 1, role: () => ascRole }
  else if (sibGroup) residuary = sibGroup
  else if (agnates.length && !grandfatherWithSiblings && !childBlocks) {
    const best = agnates[0]
    residuary = {
      ids: agnates.filter((a) => a.k === best.k && a.degree === best.degree && a.full === best.full).map((a) => a.id),
      weight: () => 1,
      role: () => 'agnate',
    }
  }
  const agnateBlocker = residuary?.ids[0] ?? childBlocks ?? g ?? sibBlocker ?? undefined
  block(
    agnates.filter((a) => !residuary?.ids.includes(a.id)).map((a) => a.id),
    () => 'agnate',
    agnateBlocker,
  )

  // ── Musyarakah: husband ½, mother/grandmother ⅙, 2+ maternal siblings ⅓ — full brothers left with
  // nothing share the maternal siblings' ⅓ with them equally (accepted in the Syafi'i school). ──
  const matGiven = matSibs.filter((id) => fard.has(id))
  let musyarakah: string[] = []
  if (husband.length && matGiven.length >= 2 && fullB.length && residuary === sibGroup && cmp(fardTotal(), ONE) >= 0) {
    notes.push('musyarakah')
    musyarakah = [...fullB, ...fullS]
    for (const id of matGiven) fard.delete(id)
    give([...matGiven, ...musyarakah], q(1, 3), 'maternalSibling')
    for (const id of musyarakah) {
      roles.set(id, sibRole(id))
      fard.get(id)!.role = sibRole(id)
    }
    residuary = null
  }

  // ── Totals: 'awl when the fixed shares exceed the whole; residue otherwise ──
  let total = add(fardTotal(), sum([...extra.values()].map((v) => v.share)))
  const base = [...fard.values(), ...extra.values()].map((v) => v.share.d).reduce(lcm, 1)
  let awlTo: number | undefined
  let scale = ONE
  if (cmp(total, ONE) > 0) {
    notes.push('awl')
    awlTo = (total.n * base) / total.d
    scale = div(ONE, total)
    total = ONE
  }
  const heirs: Heir[] = [
    ...[...fard].map(([id, v]) => ({
      id,
      role: v.role,
      share: mul(v.share, scale),
      basis: (musyarakah.includes(id) ? 'musyarakah' : residuary?.ids.includes(id) ? 'fard+ashabah' : 'fard') as Basis,
    })),
    ...[...extra].map(([id, v]) => ({ id, role: v.role, share: mul(v.share, scale), basis: v.basis })),
  ]

  let left = sub(ONE, total)
  if (residuary && cmp(left, ZERO) > 0) {
    const w = residuary.ids.reduce((n, id) => n + residuary!.weight(id), 0)
    for (const id of residuary.ids) {
      const part = mul(left, q(residuary.weight(id), w))
      const existing = heirs.find((h) => h.id === id)
      if (existing) existing.share = add(existing.share, part)
      else heirs.push({ id, role: residuary.role(id), share: part, basis: 'ashabah' })
    }
    left = ZERO
  } else if (residuary) block(residuary.ids.filter((id) => !fard.has(id)), residuary.role, undefined, 'nothing-left')

  // ── Radd: the surplus goes back to the fixed-share heirs — not the spouse in Syafi'i;
  // KHI Art. 193 makes no exception, so there the spouse shares it too. ──
  const isSpouse = (h: Heir) => h.role === 'husband' || h.role === 'wife'
  const blood = heirs.filter((h) => !isSpouse(h))
  const raddable = khi && blood.length ? heirs : blood
  if (cmp(left, ZERO) > 0 && raddable.length) {
    notes.push(raddable.some(isSpouse) ? 'raddSpouse' : 'radd')
    const pool = sum(raddable.map((h) => h.share))
    for (const h of raddable) {
      h.share = add(h.share, mul(left, div(h.share, pool)))
      h.basis = 'radd'
    }
    left = ZERO
  }

  return { heirs, blocked, notes, base, awlTo, left, roleOf: (id) => roles.get(id) ?? 'arham' }
}

/**
 * KHI Art. 185, ahli waris pengganti: a child of the deceased who died before them stands in
 * the calculation as if alive, and their share passes to their own eligible children (a male
 * getting twice a female). Grandchildren only: a substitute's own children don't substitute.
 * Art. 185(2): a substitute may not get more than an heir of the same degree as the one
 * replaced — read here as the largest share among the living children; the excess goes back
 * to the living children in proportion to their shares.
 */
function withPengganti(
  doc: TreeDoc,
  D: string,
  eligible: (id: string) => boolean,
  status: (id: string) => 'alive' | 'dead' | 'ask' | 'skip',
): Core {
  const P = doc.people
  const children = unionsOf(doc, D).flatMap((u) => u.children)
  const kidsOf = (id: string) => unionsOf(doc, id).flatMap((u) => u.children)
  const replaced = new Map<string, string[]>() // dead child → their eligible children
  for (const c of children)
    if (status(c) === 'dead' && P[c].muslim) { // a non-Muslim child had no share to pass on
      const subs = kidsOf(c).filter(eligible)
      if (subs.length) replaced.set(c, subs)
    }
  const substitutes = new Set([...replaced.values()].flat())
  const result = core(doc, D, (id) => replaced.has(id) || (eligible(id) && !substitutes.has(id)), true, true)
  if (!replaced.size) return result

  const heirs = result.heirs.filter((h) => !replaced.has(h.id))
  const living = heirs.filter((h) => children.includes(h.id))
  const cap = living.length ? living.map((h) => h.share).reduce((a, b) => (cmp(a, b) >= 0 ? a : b)) : null
  for (const [child, subs] of replaced) {
    let share = result.heirs.find((h) => h.id === child)?.share ?? ZERO
    if (eq(share, ZERO)) continue
    if (cap && cmp(share, cap) > 0) {
      const excess = sub(share, cap)
      share = cap
      const pool = sum(living.map((h) => h.share))
      for (const h of living) h.share = add(h.share, mul(excess, div(h.share, pool)))
      result.notes.push('penggantiCap')
    }
    const w = subs.reduce((n, id) => n + (P[id].gender === 'male' ? 2 : 1), 0)
    for (const id of subs)
      heirs.push({
        id,
        role: P[id].gender === 'male' ? 'grandson' : 'granddaughter',
        share: mul(share, q(P[id].gender === 'male' ? 2 : 1, w)),
        basis: 'pengganti',
      })
  }
  result.notes.push('pengganti')
  const blocked = result.blocked.filter((b) => !replaced.has(b.id))
  return { ...result, heirs, blocked }
}

/**
 * Dzawil arham by tanzil: each distant relative stands in the place of the heir
 * they come through — a daughter's (or son's daughter's) children through her,
 * a sister's children through the sister, a brother's daughters through the
 * brother, the maternal grandfather through the mother. The principals' shares
 * are worked out as if they were the heirs, then split among their nearest
 * eligible relatives in that line, a male getting twice a female.
 *
 * ponytail: covers these common lines only; aunts, maternal uncles and cousins'
 * daughters (where the tanzil scholars differ) aren't included yet.
 */
function dzawilArham(doc: TreeDoc, D: string, eligible: (id: string) => boolean): { id: string; weight: Q }[] {
  const P = doc.people
  const kids = (id: string) => unionsOf(doc, id).flatMap((u) => u.children)
  const male = (id: string) => P[id].gender === 'male'
  const lines = new Map<string, string[]>() // principal → the arham standing in for them

  const nearestBelow = (id: string, daughtersOnly = false): string[] => {
    for (let gen = kids(id).filter((c) => !daughtersOnly || !male(c)); gen.length; gen = gen.flatMap(kids)) {
      const found = gen.filter(eligible)
      if (found.length) return found
    }
    return []
  }
  // Female agnatic descendants (daughters, son's daughters …): their descendants.
  for (let line = [D]; line.length; line = line.flatMap(kids).filter(male))
    for (const c of line.flatMap(kids)) if (!male(c)) lines.set(c, nearestBelow(c))
  // Siblings: sisters' and maternal brothers' children; full/paternal brothers' daughters.
  const pu = parentUnion(doc, D)
  const [dad, mum] = pu?.partners ?? []
  const sibs = [...new Set([dad, mum].filter(Boolean).flatMap((p) => kids(p!)))].filter((s) => s !== D)
  for (const s of sibs) {
    const viaFather = !!dad && parentUnion(doc, s)?.partners[0] === dad
    lines.set(s, nearestBelow(s, male(s) && viaFather))
  }
  // Maternal grandfather, standing in for the mother.
  const mgf = mum ? parentUnion(doc, mum)?.partners[0] : undefined
  if (mum && mgf && eligible(mgf)) lines.set(mum, [mgf])

  const principals = [...lines].filter(([, arham]) => arham.length)
  if (!principals.length) return []
  const stand = new Set(principals.map(([p]) => p))
  const virtual = core(doc, D, (id) => stand.has(id), false, false)
  const out: { id: string; weight: Q }[] = []
  for (const [p, arham] of principals) {
    const share = virtual.heirs.find((h) => h.id === p)?.share ?? ZERO
    if (eq(share, ZERO)) continue
    const w = arham.reduce((n, id) => n + (male(id) ? 2 : 1), 0)
    for (const id of arham) out.push({ id, weight: mul(share, q(male(id) ? 2 : 1, w)) })
  }
  return out
}

/**
 * Prophets leave no inheritance (hadith: "We prophets are not inherited from;
 * what we leave is charity"), so faraid isn't calculated for them.
 * ponytail: recognised by the ﷺ honorific in the name; add a field if other prophets are added.
 */
export const leavesNoInheritance = (name: string | null) => !!name && name.includes('ﷺ')
