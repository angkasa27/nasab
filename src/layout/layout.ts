import type { TreeDoc, Union } from '../model/types'
import { parentUnion, partnerOf, unionsOf } from '../model/ops'
import { generations } from './generations'

/**
 * Every size here is a whole number of background dots (GRID apart), so cards, lines and rows
 * sit on the dot grid. The card is an even number of dots wide, so its centre is on a dot too,
 * which keeps parents centred over their children without leaving the grid.
 */
export const GRID = 24
export const CARD = { w: 10 * GRID, h: 3 * GRID }
const DOT = 10
const GAP = 2 * GRID
/** Between spouses in one household: room for the marriage dot (a button) and the + buttons. */
export const SPOUSE_GAP = 6 * GRID
const ROW = 8 * GRID
const LANE = GRID

export interface Placed {
  id: string
  x: number
  y: number
}
export interface LayoutEdge {
  id: string
  source: string
  target: string
  kind: 'partner' | 'child'
  divorced: boolean
  /** Child lines: height of the horizontal bar above the children. */
  barY?: number
}
export interface Layout {
  people: Placed[]
  /** `side`: spouses are neighbours, so the line runs straight between their cards. */
  unions: (Placed & { side: boolean })[]
  edges: LayoutEdge[]
}

/** A `collapsed` entry that folds a person's parents' side away (other entries are union ids). */
export const upKey = (personId: string) => `up:${personId}`

/**
 * What a fold leaves on screen. Walking out from `starts` and the root, people are shown as
 * they're reached, with these rules:
 * - Spouses are one package: reaching someone shows their spouses too. `forced` (the folded
 *   couple's children, or the folded person's parents, with their spouses) never show, so
 *   every fold hides something, and a spouse goes with them.
 * - A child on the folded side shows only when both parents are shown and `blocked` allows it.
 * - Nobody on the folded side climbs to their parents; `noClimb` doesn't either, and the folded
 *   couple (`foldedKids`) shows no children.
 * Whoever isn't reached is hidden, so in-laws reached only through the folded part go with it.
 */
function shownAfterFold(
  doc: TreeDoc,
  starts: string[],
  side: Set<string>,
  forced: Set<string>,
  opts: { blocked: (child: string) => boolean; noClimb?: string; foldedKids?: string },
) {
  // "The rest of the tree" is anchored at the root. When the root only goes along as the spouse
  // of someone folded away, it's anchored at the root's nearest ancestors who stay. When the
  // root is on the folded side itself (folding above an uncle), there is no rest: just his branch.
  const anchors = () => {
    if (side.has(doc.rootId)) return []
    const seen = new Set<string>()
    for (let gen = [doc.rootId]; gen.length; ) {
      const ok = gen.filter((p) => !side.has(p) && !forced.has(p))
      if (ok.length) return ok
      gen = gen.flatMap((p) => parentUnion(doc, p)?.partners ?? []).filter((p) => !seen.has(p) && (seen.add(p), true))
    }
    return []
  }
  const from = [...starts, ...anchors()]
  const shown = new Set<string>()
  const queue: string[] = []
  const show = (p: string) => !shown.has(p) && !forced.has(p) && (shown.add(p), queue.push(p))
  from.forEach(show)
  while (queue.length) {
    const q = queue.shift()!
    for (const u of unionsOf(doc, q)) {
      const other = partnerOf(u, q)
      show(other)
      if (u.id === opts.foldedKids || !shown.has(other)) continue
      for (const c of u.children) if (!side.has(c) || !opts.blocked(c)) show(c)
    }
    const pu = parentUnion(doc, q)
    if (pu && q !== opts.noClimb && !side.has(q)) {
      pu.partners.forEach((p) => !side.has(p) && show(p))
      pu.children.forEach((c) => !side.has(c) && show(c))
    }
  }
  return new Set(Object.keys(doc.people).filter((p) => !shown.has(p)))
}

/** Everyone below these people (children, grandchildren …), including them. */
function withDescendants(doc: TreeDoc, start: Iterable<string>): Set<string> {
  const out = new Set(start)
  for (const p of out) for (const u of unionsOf(doc, p)) u.children.forEach((c) => out.add(c))
  return out
}

function ancestorsOf(doc: TreeDoc, start: Iterable<string>): Set<string> {
  const out = new Set<string>()
  const up = (p: string) => parentUnion(doc, p)?.partners.forEach((a) => !out.has(a) && (out.add(a), up(a)))
  for (const p of start) up(p)
  return out
}

/** These people and everyone married to them, and to those, and so on (spouses are one package). */
function withSpouses(doc: TreeDoc, start: Iterable<string>, except: Set<string>): Set<string> {
  const out = new Set([...start].filter((p) => !except.has(p)))
  for (const p of out) for (const u of unionsOf(doc, p)) if (!except.has(partnerOf(u, p))) out.add(partnerOf(u, p))
  return out
}

/**
 * Folding upward from `id`: hides the line above id (parents, grandparents …) with everyone
 * descended from it, but stops where it meets another line of id's own family. When id's
 * branch married back into the same family (Maya marrying her cousin Rudi), the ancestors they
 * share stay, with their children and those children's spouses, since they belong to the other
 * line too. id's own parents always hide, so the fold always hides something.
 */
export function hiddenAbove(doc: TreeDoc, id: string): Set<string> {
  const parents = parentUnion(doc, id)?.partners ?? []
  if (!parents.length) return new Set()
  const line = ancestorsOf(doc, [id])
  const own = withDescendants(doc, [id])
  const spousesOfOwn = [...own].flatMap((p) => unionsOf(doc, p).map((u) => partnerOf(u, p))).filter((p) => !own.has(p))
  const shared = new Set([...ancestorsOf(doc, spousesOfOwn)].filter((a) => line.has(a)))
  const sharedKids = [...line].filter((a) => parentUnion(doc, a)?.partners.some((p) => shared.has(p)))
  const stays = new Set([...shared, ...withSpouses(doc, sharedKids, own)].filter((a) => line.has(a) && !parents.includes(a)))
  const hiddenLine = [...line].filter((a) => !stays.has(a))
  const side = new Set([...withDescendants(doc, hiddenLine)].filter((p) => !own.has(p) && !stays.has(p)))
  return shownAfterFold(doc, [id], side, withSpouses(doc, parents, own), { blocked: (c) => line.has(c), noClimb: id })
}

/**
 * Folding a couple down: hides their children (with their spouses) and everyone below, plus
 * anyone attached only through them. A grandchild or later who married someone still shown
 * stays beside them, without the line up to their parents.
 */
export function hiddenBelow(doc: TreeDoc, unionId: string): Set<string> {
  const u = doc.unions[unionId]
  if (!u?.children.length) return new Set()
  const kids = withSpouses(doc, u.children, new Set(u.partners))
  return shownAfterFold(doc, [...u.partners], withDescendants(doc, u.children), kids, { blocked: () => false, foldedKids: unionId })
}

/** Who disappears for these collapsed entries: union ids fold down, upKey(person) folds up. */
export function hiddenBy(doc: TreeDoc, collapsed: Set<string>): Set<string> {
  const hidden = new Set<string>()
  for (const key of collapsed)
    (key.startsWith('up:') ? hiddenAbove(doc, key.slice(3)) : hiddenBelow(doc, key)).forEach((h) => hidden.add(h))
  return hidden
}

/**
 * Classic family-chart placement. A household (a person plus spouses in the
 * same row) is laid out after its children: kids packed left to right, each
 * with their own family below, parents centred above them. If someone already
 * sits there, the whole family below shifts right instead of being torn apart.
 *
 * Spouses who married in (no parents here) sit beside their partner. A spouse
 * with their own family sits at the end of the sibling block, toward that
 * family; the last sibling keeps all spouses beside them in marriage order.
 * A cross-generation couple's children belong to the lower partner.
 *
 * Starts at the top of Me's father's line (father's side on the left); other
 * families (maternal, in-laws) follow as whole blocks, closest to Me first.
 */
export function arrange(doc: TreeDoc, visible: Set<string>, closeness: string[], row: (id: string) => number) {
  const x: Record<string, number> = {}
  const claimed = new Set<string>()
  const next = new Map<number, number>() // next free x per row
  const bump = (id: string) => next.set(row(id), Math.max(next.get(row(id)) ?? -Infinity, x[id] + CARD.w + GAP))
  const shift = (ids: string[], d: number) =>
    ids.forEach((id) => {
      x[id] += d
      bump(id)
    })
  const mid = (ids: string[]) => {
    const cs = ids.map((id) => x[id] + CARD.w / 2)
    return (Math.min(...cs) + Math.max(...cs)) / 2
  }
  const byBirth = (ids: string[]) =>
    ids
      .filter((c) => visible.has(c))
      .sort(
        (a, b) =>
          doc.people[a].birthOrder - doc.people[b].birthOrder ||
          (doc.people[a].multipleBirthGroup ?? '').localeCompare(doc.people[b].multipleBirthGroup ?? ''),
      )
  const freeSpouses = (id: string) =>
    unionsOf(doc, id)
      .map((u) => partnerOf(u, id))
      .filter((sp) => visible.has(sp) && row(sp) === row(id) && !claimed.has(sp))

  /**
   * Siblings left to right; returns everyone placed, for shifting. A spouse sits right beside
   * them when she has no family shown, or when they're the last sibling (so her family can
   * follow on the right). Otherwise she's left for her own family, to sit with her siblings,
   * and the couple is joined by a longer marriage line.
   */
  const block = (ids: string[]): string[] => {
    const out: string[] = []
    ids.forEach((id, i) => {
      if (claimed.has(id) || !visible.has(id)) return
      const sps = freeSpouses(id)
      const parentsShown = (sp: string) => {
        const pu = parentUnion(doc, sp)
        return !!pu && pu.partners.some((p) => visible.has(p))
      }
      const inline = sps.filter((sp) => i === ids.length - 1 || !parentsShown(sp))
      out.push(...household([id, ...inline]))
    })
    return out
  }

  /**
   * members[0] leads; the rest are spouses in marriage order. Each spouse sits
   * above the children of their marriage to the leader (so you can see who
   * the mother is); the leader sits just left of the first spouse, so the
   * first couple's children are centred under the two of them.
   */
  const household = (members: string[]): string[] => {
    members.forEach((m) => claimed.add(m))
    const [lead] = members
    const owns = (a: string, b: string) => members.includes(a) && row(a) >= row(b)
    const us = [...new Set(members.flatMap((m) => unionsOf(doc, m)))].filter(
      (u) => u.partners.every((p) => visible.has(p)) && (owns(u.partners[0], u.partners[1]) || owns(u.partners[1], u.partners[0])),
    )
    // Group each marriage's children under the member they belong to.
    const slot = (u: (typeof us)[number]) => {
      const other = members.find((m, i) => i > 0 && u.partners.includes(m))
      return other ? members.indexOf(other) : 0
    }
    const kids: string[][] = members.map(() => [])
    const subs: string[][] = members.map(() => [])
    for (const u of us) kids[slot(u)].push(...byBirth(u.children))
    kids.forEach((ks, i) => subs[i].push(...block(ks)))

    const step = CARD.w + GAP
    const spouseStep = CARD.w + SPOUSE_GAP
    // A child placed earlier by another family (a wife next to her husband) only counts for
    // centring the parents if no other family's cards sit between her and her siblings here;
    // otherwise the parents would float in between, above neither.
    const own = new Set(subs.flat())
    const near = (k: string, i: number) => {
      const mine = kids[i].filter((c) => own.has(c)).map((c) => x[c])
      if (own.has(k) || !mine.length) return true
      const [lo, hi] = [Math.min(x[k], ...mine), Math.max(x[k], ...mine)]
      return !Object.keys(x).some((c) => c !== k && !own.has(c) && row(c) === row(k) && x[c] > lo && x[c] < hi)
    }
    const placed = (i: number) => kids[i].filter((k) => k in x && near(k, i))
    const want = (i: number) => {
      if (placed(i).length) return mid(placed(i)) + (i === 1 && !placed(0).length ? spouseStep / 2 : 0) - CARD.w / 2
      if (i === 0 && members.length > 1 && placed(1).length) return mid(placed(1)) - spouseStep / 2 - CARD.w / 2
      return -Infinity
    }
    let prev = (next.get(row(lead)) ?? -Infinity) - step
    members.forEach((m, i) => {
      const w = want(i)
      // Only the first spouse sits beside the leader with the marriage dot between them; later
      // spouses' lines run below, so they're spaced like any other card.
      let at = Math.max(w, prev + (i === 1 ? spouseStep : step))
      if (!Number.isFinite(at)) at = 0
      // Pushed right of where it wants to be: move this and later families along.
      if (Number.isFinite(w) && at > w) for (let j = i; j < members.length; j++) shift(subs[j], at - w)
      x[m] = at
      bump(m)
      prev = at
    })
    return [...members, ...subs.flat()]
  }

  const top = (id: string) => {
    for (let pu = parentUnion(doc, id); pu && visible.has(pu.partners[0]) && !claimed.has(pu.partners[0]); pu = parentUnion(doc, id))
      id = pu.partners[0]
    return id
  }
  for (const id of [doc.rootId, ...closeness]) if (visible.has(id) && !claimed.has(id)) block([top(id)])
  return x
}

/**
 * Rows when some people are folded away. Rows normally come from the whole tree (true
 * generations), but a fold can hide the link that put a couple on different rows: Fatimah sits
 * a row below her husband Ali because she is the Prophet's daughter, and with her father's branch
 * folded, nothing on screen explains that. So the rows are worked out again from the people still
 * shown, then lined up with the full rows at the visible person nearest the root: everyone keeps
 * their row, except those whose row only came from someone hidden. Pieces not connected to that
 * person keep their full rows.
 */
function visibleGenerations(doc: TreeDoc, hidden: Set<string>, full: Map<string, number>): Map<string, number> {
  const anchor = [...full.keys()].find((id) => !hidden.has(id))
  if (!anchor) return full
  const shown = (id: string) => !hidden.has(id)
  const sub: TreeDoc = {
    rootId: anchor,
    people: Object.fromEntries(Object.entries(doc.people).filter(([id]) => shown(id))),
    unions: Object.fromEntries(
      Object.entries(doc.unions)
        .filter(([, u]) => u.partners.every(shown))
        .map(([id, u]) => [id, { ...u, children: u.children.filter(shown) }]),
    ),
  }
  const g = generations(sub)
  const shift = full.get(anchor)! - g.get(anchor)!
  const out = new Map(full)
  for (const [id, v] of g) out.set(id, v + shift)
  return out
}

export function layout(doc: TreeDoc, collapsed = new Set<string>()): Layout {
  const hidden = hiddenBy(doc, collapsed)
  const full = generations(doc)
  const gen = hidden.size ? visibleGenerations(doc, hidden, full) : full
  const minGen = Math.min(...gen.values())
  const row = (id: string) => gen.get(id)! - minGen

  const visible = new Set(Object.keys(doc.people).filter((id) => !hidden.has(id)))
  const x = arrange(doc, visible, [...gen.keys()], row)
  const people = Object.values(doc.people).filter((p) => visible.has(p.id))
  const unions = Object.values(doc.unions).filter((u) => u.partners.every((p) => visible.has(p)))
  const unionRow = (u: (typeof unions)[number]) => Math.max(row(u.partners[0]), row(u.partners[1]))
  const sameRow = (u: (typeof unions)[number]) => row(u.partners[0]) === row(u.partners[1])
  const kidsOf = (u: (typeof unions)[number]) => u.children.filter((c) => c in x)

  const edges: LayoutEdge[] = []
  for (const u of unions) {
    const divorced = u.status === 'divorced'
    for (const p of u.partners) edges.push({ id: `${p}>${u.id}`, source: p, target: u.id, kind: 'partner', divorced })
    const kids = u.children.filter((c) => visible.has(c)).sort((a, b) => doc.people[a].birthOrder - doc.people[b].birthOrder)
    for (const c of kids) edges.push({ id: `${u.id}>${c}`, source: u.id, target: c, kind: 'child', divorced: false })
  }

  const rows = new Map<number, string[]>()
  for (const p of people) rows.set(row(p.id), [...(rows.get(row(p.id)) ?? []), p.id])
  for (const ids of rows.values()) ids.sort((a, b) => x[a] - x[b])

  // Centre of a couple's marriage dot.
  const dotCenter = (u: (typeof unions)[number]) => {
    const [a, b] = u.partners
    if (row(a) === row(b)) return (x[a] + x[b] + CARD.w) / 2
    // Cross-generation couple: dot sits under the lower partner, toward the other.
    const [low, high] = row(a) > row(b) ? [a, b] : [b, a]
    return x[low] + (x[high] > x[low] ? CARD.w + GAP / 2 : -GAP / 2)
  }

  const unionX: Record<string, number> = {}
  const span: Record<string, [number, number]> = {}
  // Spouses sitting next to each other get a straight side-to-side line, dot in the gap.
  const pos = new Map<string, number>()
  for (const ids of rows.values()) ids.forEach((id, i) => pos.set(id, i))
  const side = new Set(
    unions.filter((u) => sameRow(u) && Math.abs(pos.get(u.partners[0])! - pos.get(u.partners[1])!) === 1).map((u) => u.id),
  )
  for (const u of unions) {
    const [a, b] = u.partners
    if (side.has(u.id)) {
      unionX[u.id] = Math.min(x[a], x[b]) + CARD.w + (Math.abs(x[a] - x[b]) - CARD.w - DOT) / 2
      continue
    }
    let ux = dotCenter(u) - DOT / 2
    // A bracket marriage's dot sits above its children, so their line drops straight
    // (for a later wife, that is under her).
    const kids = kidsOf(u)
    if (kids.length) {
      const cs = kids.map((k) => x[k] + CARD.w / 2)
      ux = (Math.min(...cs) + Math.max(...cs)) / 2 - DOT / 2
    }
    unionX[u.id] = ux
    const cs = [x[a], x[b]].map((v) => v + CARD.w / 2)
    span[u.id] = [Math.min(...cs, ux), Math.max(...cs, ux)]
  }
  // Lines that overlap sideways get separate depths (lanes) so they never merge:
  // marriage brackets below a row, and children's bars above a row.
  const lanes = (items: { id: string; row: number; span: [number, number] }[]) => {
    const out: Record<string, number> = {}
    const byRow = new Map<number, typeof items>()
    for (const it of items) byRow.set(it.row, [...(byRow.get(it.row) ?? []), it])
    for (const its of byRow.values()) {
      const ends: number[] = [] // rightmost end per lane
      for (const it of [...its].sort((a, b) => a.span[0] - b.span[0])) {
        let l = ends.findIndex((end) => end + 8 < it.span[0])
        if (l < 0) l = ends.length
        ends[l] = it.span[1]
        out[it.id] = l
      }
    }
    return out
  }
  const lane = lanes(unions.filter((u) => !side.has(u.id)).map((u) => ({ id: u.id, row: unionRow(u), span: span[u.id] })))
  const barSpan = (u: (typeof unions)[number]): [number, number] => {
    const cs = [...kidsOf(u).map((k) => x[k] + CARD.w / 2), unionX[u.id] + DOT / 2]
    return [Math.min(...cs), Math.max(...cs)]
  }
  const withKids = unions.filter((u) => kidsOf(u).length)
  const barLane = lanes(withKids.map((u) => ({ id: u.id, row: unionRow(u) + 1, span: barSpan(u) })))

  // Rows grow to fit their stacked lines, so lines never cut through cards.
  const maxRow = Math.max(...people.map((p) => row(p.id)))
  const deepest = (m: Record<string, number>, ids: string[]) => Math.max(0, ...ids.filter((id) => id in m).map((id) => m[id] + 1))
  const rowY = [0]
  for (let r = 0; r < maxRow; r++) {
    const brackets = deepest(lane, unions.filter((u) => unionRow(u) === r).map((u) => u.id))
    const bars = Math.max(0, deepest(barLane, withKids.filter((u) => unionRow(u) + 1 === r + 1).map((u) => u.id)) - 1)
    rowY.push(rowY[r] + ROW + (brackets + bars) * LANE)
  }
  for (const e of edges)
    if (e.kind === 'child') e.barY = rowY[unionRow(doc.unions[e.source])! + 1] - GRID - barLane[e.source] * LANE

  return {
    people: people.map((p) => ({ id: p.id, x: x[p.id], y: rowY[row(p.id)] })),
    unions: unions.map((u) => ({
      id: u.id,
      x: unionX[u.id],
      y: side.has(u.id) ? rowY[unionRow(u)] + (CARD.h - DOT) / 2 : rowY[unionRow(u)] + CARD.h + GRID + lane[u.id] * LANE - DOT / 2, // centred on the grid line
      side: side.has(u.id),
    })),
    edges,
  }
}
