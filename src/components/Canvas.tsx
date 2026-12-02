import { createContext, memo, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  Background,
  BaseEdge,
  ControlButton,
  Controls,
  getSmoothStepPath,
  Handle,
  NodeToolbar,
  Position,
  ReactFlow,
  useReactFlow,
  useStore,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import { ChevronDown, ChevronUp, Heart, Locate, Maximize, Minus, Pencil, Plus, User, Users } from 'lucide-react'
import type { Gender, Person, TreeDoc } from '../model/types'
import * as ops from '../model/ops'
import { useTranslation } from 'react-i18next'
import { CARD, GRID, hiddenAbove, hiddenBy, layout, upKey } from '../layout/layout'
import { Badge, type BadgeInfo } from './Badge'
import { IconButton, Menu, MenuChip, MenuGroup, MenuItem, Tip } from './ui'

/** What a selected card needs to add relatives around itself. */
export interface Editor {
  doc: TreeDoc
  /** Commits an edit; `edit` opens the details panel on the new person. */
  apply: (r: ops.Result, edit?: boolean) => void
  edit: (id: string) => void
  /** No tree yet: the start form, shown in place of the (draft) root card. */
  start?: ReactNode
}
export const EditorContext = createContext<Editor | null>(null)

type PersonData = {
  person: Person
  badge?: BadgeInfo
  label: string
  isViewpoint: boolean
  selected: boolean
  /** Show the + buttons (build mode, selected). */
  building: boolean
  /** Just deselected: the buttons are still there, shrinking away. */
  leaving: boolean
  /** How many people folding this person's parents' side hides (0: nothing to fold, or not shown). */
  upHides: number
  upCollapsed: boolean
  /** Folds (collapsed keys) that hide this person's parents, spouse or children, and whose fold it is. */
  parentsHiddenBy: Folded | null
  /** Opens or closes a fold; `anchor` is the card that should stay put on screen. */
  onToggle: (key: string, anchor?: string) => void
}
type UnionData = {
  /** How many people collapsing this couple hides (0 when they have no children). */
  hides: number
  collapsed: boolean
  /** Another fold hides this couple's children (folding up from a grandchild): shown like a fold here. */
  foldedElsewhere: Folded | null
  /** A partner, kept in place on screen when that other fold opens. */
  anchor: string
  onToggle: (key: string, anchor?: string) => void
}
/** Folds (collapsed keys) that hide someone next to a card or dot, how many they hide, and whose fold it is. */
type Folded = { keys: string[]; at: string; count: number }
type PersonNodeT = Node<PersonData, 'person'>
type UnionNodeT = Node<UnionData, 'union'>

const DOT_SIZE = 1.5

const year = (d: Person['birth']) => d?.year ?? '?'

/** First letter of the name, for the avatar. */
const initial = (name: string | null) => name?.match(/\p{L}/u)?.[0]?.toUpperCase()

export function Avatar({ person, large }: { person: Person; large?: boolean }) {
  const letter = initial(person.name)
  return (
    <div className={`avatar ${person.gender} ${large ? 'lg' : ''}`} aria-hidden>
      {letter ?? <User size={large ? 22 : 18} strokeWidth={2} />}
    </div>
  )
}

const Dot = ({ g }: { g: Gender }) => <span className={`dot ${g}`} />

const PersonCard = memo(({ data }: NodeProps<PersonNodeT>) => {
  const { t } = useTranslation()
  const editor = useContext(EditorContext)
  const p = data.person
  // Living: just the birth year ("1990"). Deceased: a range with "?" for an unknown year
  // ("1990 – ?"), or, when both years are unknown, only the "Alm." tag. Each part is its own
  // span so Save as can hide birth or death years ([data-hide] in styles.css).
  const hasYears = p.deceased ? !!(p.birth || p.death) : !!p.birth
  if (editor?.start)
    return (
      <div className="start-node nopan nodrag">
        <Handle type="target" position={Position.Top} />
        {editor.start}
      </div>
    )
  return (
    <div className={`card ${p.gender} ${data.isViewpoint ? 'me' : ''} ${data.selected ? 'selected' : ''} ${data.leaving ? 'leaving' : ''} ${p.name ? '' : 'unknown'} ${p.deceased ? 'deceased' : ''}`}>
      <Handle type="target" position={Position.Top} />
      <Avatar person={p} />
      <div className="info">
        <div className="name">{p.name ?? t('unknown')}</div>
        <div className="rel">{data.label}</div>
        {(hasYears || p.deceased) && (
          <div className="years">
            {hasYears && <span className={`born ${p.birth ? '' : 'unknown'}`}>{year(p.birth)}</span>}
            {hasYears && p.deceased && <span className={`died ${p.death ? '' : 'unknown'}`}><span className="dash"> – </span>{year(p.death)}</span>}
            {/* With years, the tag only shows when Save as hides some of them. */}
            {p.deceased && <span className={`tag ${hasYears ? 'spare' : ''}`}>{t('deceased', { context: p.gender })}</span>}
          </div>
        )}
      </div>
      {data.badge && <Badge info={data.badge} />}
      {data.parentsHiddenBy && !data.upCollapsed ? (
        <Tip label={t('canvas.relativesHidden', { name: data.parentsHiddenBy.at })} side="top">
          <button
            type="button"
            className="union-toggle up-toggle collapsed nopan nodrag"
            aria-expanded={false}
            onClick={(e) => {
              e.stopPropagation()
              data.parentsHiddenBy!.keys.forEach((k) => data.onToggle(k, p.id))
            }}
          >
            <span className="union-count">+{data.parentsHiddenBy.count}</span>
          </button>
        </Tip>
      ) : data.upHides > 0 && (
        <Tip label={t(data.upCollapsed ? 'canvas.showAncestors' : 'canvas.hideAncestors')} side="top">
          <button
            type="button"
            className={`union-toggle up-toggle nopan nodrag ${data.upCollapsed ? 'collapsed' : ''}`}
            aria-expanded={!data.upCollapsed}
            onClick={(e) => {
              e.stopPropagation()
              data.onToggle(upKey(p.id), p.id)
            }}
          >
            {data.upCollapsed ? <span className="union-count">+{data.upHides}</span> : <ChevronDown size={12} strokeWidth={3} />}
          </button>
        </Tip>
      )}
      {data.building && editor && (
        <IconButton
          className="card-edit"
          label={t('panel.edit')}
          side="top"
          onClick={(e) => {
            e.stopPropagation()
            editor.edit(p.id)
          }}
        >
          <Pencil size={16} />
        </IconButton>
      )}
      {data.building && editor && <AddButtons doc={editor.doc} id={p.id} apply={editor.apply} leaving={data.leaving} />}
      <Handle type="source" position={Position.Bottom} />
      <Handle type="source" id="sl" position={Position.Left} />
      <Handle type="source" id="sr" position={Position.Right} />
      <Handle type="target" id="tl" position={Position.Left} />
      <Handle type="target" id="tb" position={Position.Bottom} />
    </div>
  )
})

/**
 * The add buttons around a selected card: parents above, siblings left, spouse right, children below.
 * Above and below have room for a label; the sides sit in the narrow gap between cards, so they show the relationship's icon instead.
 */
function AddButtons({ doc, id, apply, leaving }: { doc: TreeDoc; id: string; apply: Editor['apply']; leaving: boolean }) {
  const { t } = useTranslation()
  // Toolbar offsets are screen pixels, but the selection ring (RING px outside the card) zooms with
  // the card: clear the ring at any zoom, then keep the gap.
  const ring = RING * useStore((s) => s.transform[2])
  const p = doc.people[id]
  if (!p) return null
  const name = (pid: string) => doc.people[pid].name ?? t('unknown')
  const unions = ops.unionsOf(doc, id)
  const linkable = ops.linkCandidates(doc, id)
  const add = (r: ops.Result) => apply(r, true)
  // The sides: a small + and the relationship's icon, narrow enough for the gap between two cards.
  const side = (icon: React.ReactNode) => (
    <>
      <Plus size={12} strokeWidth={3} />
      {icon}
    </>
  )
  const pill = (text: string) => (
    <>
      <Plus size={16} strokeWidth={2.5} />
      <span>{text}</span>
    </>
  )
  const item = (g: Gender, text: string, r: () => ops.Result) => (
    <MenuItem key={text} icon={<Dot g={g} />} onClick={() => add(r())}>
      {text}
    </MenuItem>
  )
  return (
    <>
      {!ops.parentUnion(doc, id) && (
        <NodeToolbar className={`nopan nodrag at-top ${leaving ? 'leaving' : ''}`} isVisible position={Position.Top} offset={ring + 3}>
          <Menu trigger={pill(t('canvas.parent'))} label={t('canvas.addParent')} className="add pill" side="top" align="center">
            {item('male', t('panel.father'), () => ops.addParent(doc, id, 'male'))}
            {item('female', t('panel.mother'), () => ops.addParent(doc, id, 'female'))}
          </Menu>
        </NodeToolbar>
      )}
      <NodeToolbar className={`nopan nodrag at-left ${leaving ? 'leaving' : ''}`} isVisible position={Position.Left} offset={ring + 4}>
        <Menu trigger={side(<Users size={16} />)} label={t('canvas.addSibling')} className="add pair" side="left" align="center">
          {item('male', t('panel.olderBrother'), () => ops.addSibling(doc, id, 'male', 'older'))}
          {item('female', t('panel.olderSister'), () => ops.addSibling(doc, id, 'female', 'older'))}
          {item('male', t('panel.youngerBrother'), () => ops.addSibling(doc, id, 'male', 'younger'))}
          {item('female', t('panel.youngerSister'), () => ops.addSibling(doc, id, 'female', 'younger'))}
          {item('male', t('panel.twinBrother'), () => ops.addSibling(doc, id, 'male', 'twin'))}
          {item('female', t('panel.twinSister'), () => ops.addSibling(doc, id, 'female', 'twin'))}
        </Menu>
      </NodeToolbar>
      <NodeToolbar className={`nopan nodrag at-right ${leaving ? 'leaving' : ''}`} isVisible position={Position.Right} offset={ring + 4}>
        <Menu trigger={side(<Heart size={16} />)} label={t('canvas.addSpouse')} className="add pair" side="right" align="center">
          {item(ops.opposite(p.gender), t('canvas.newSpouse', { context: p.gender }), () => ops.addSpouse(doc, id))}
          {linkable.length > 0 && (
            <MenuGroup label={t('panel.linkSpouse', { context: p.gender })}>
              <div className="ui-scroll">
                {linkable.map((q) => (
                  <MenuItem key={q.id} icon={<Avatar person={q} />} onClick={() => add(ops.linkSpouse(doc, id, q.id))}>
                    {name(q.id)}
                  </MenuItem>
                ))}
              </div>
            </MenuGroup>
          )}
        </Menu>
      </NodeToolbar>
      <NodeToolbar className={`nopan nodrag at-bottom ${leaving ? 'leaving' : ''}`} isVisible position={Position.Bottom} offset={ring + 11}>
        <Menu trigger={pill(t('canvas.child'))} label={t('canvas.addChild')} className="add pill" side="bottom" align="center">
          {unions.length <= 1
            ? [
                item('male', t('panel.son'), () => ops.addChild(doc, id, 'male', unions[0]?.id)),
                item('female', t('panel.daughter'), () => ops.addChild(doc, id, 'female', unions[0]?.id)),
              ]
            : unions.map((u) => {
                const other = ops.partnerOf(u, id)
                return (
                  <div key={u.id} className="ui-row">
                    <Avatar person={doc.people[other]} />
                    <span className="ui-row-name">{name(other)}</span>
                    {(['male', 'female'] as const).map((g) => (
                      <MenuChip key={g} onClick={() => add(ops.addChild(doc, id, g, u.id))}>
                        <Dot g={g} />
                        {t(g === 'male' ? 'panel.son' : 'panel.daughter')}
                      </MenuChip>
                    ))}
                  </div>
                )
              })}
        </Menu>
      </NodeToolbar>
    </>
  )
}

/** The marriage dot. With children, it is also the toggle that folds that couple's branch. */
const UnionDot = memo(({ id, data }: NodeProps<UnionNodeT>) => {
  const { t } = useTranslation()
  return (
    <div className={`union ${data.hides ? 'has-kids' : ''} ${data.collapsed || data.foldedElsewhere ? 'collapsed' : ''}`}>
      <Handle type="target" id="t" position={Position.Top} />
      <Handle type="target" id="l" position={Position.Left} />
      <Handle type="target" id="r" position={Position.Right} />
      <Handle type="source" position={Position.Bottom} />
      {data.foldedElsewhere && !data.collapsed ? (
        <Tip label={t('canvas.relativesHidden', { name: data.foldedElsewhere.at })} side="bottom">
          <button
            type="button"
            className="union-toggle nopan nodrag"
            aria-expanded={false}
            onClick={(e) => {
              e.stopPropagation()
              data.foldedElsewhere!.keys.forEach((k) => data.onToggle(k, data.anchor))
            }}
          >
            <span className="union-count">+{data.foldedElsewhere.count}</span>
          </button>
        </Tip>
      ) : data.hides > 0 && (
        <Tip label={t(data.collapsed ? 'canvas.showDescendants' : 'canvas.hideDescendants')} side="bottom">
          <button
            type="button"
            className="union-toggle nopan nodrag"
            aria-expanded={!data.collapsed}
            onClick={(e) => {
              e.stopPropagation()
              data.onToggle(id)
            }}
          >
            {data.collapsed ? <span className="union-count">+{data.hides}</span> : <ChevronUp size={12} strokeWidth={3} />}
          </button>
        </Tip>
      )}
    </div>
  )
})

const nodeTypes = { person: PersonCard, union: UnionDot }

/** Corner radius for every line, to match the rounded cards and buttons. */
const LINE_RADIUS = 10

/** Children's line: the horizontal bar sits just above the children, below every marriage bracket. */
function ChildEdge({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps) {
  const centerY = (data?.barY as number | undefined) ?? targetY - 24
  const [path] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: LINE_RADIUS, centerY })
  return <BaseEdge path={path} />
}
/** A childless couple who don't sit side by side: down from one, across, and up to the other. */
function CoupleEdge({ sourceX, sourceY, targetX, targetY, data }: EdgeProps) {
  const y = data?.y as number
  // Rounded corners, never wider than half the run between them.
  const r = Math.min(LINE_RADIUS, Math.abs(targetX - sourceX) / 2, Math.abs(y - sourceY), Math.abs(y - targetY))
  const dx = Math.sign(targetX - sourceX)
  const down = Math.sign(y - sourceY), up = Math.sign(targetY - y)
  return (
    <BaseEdge
      path={`M ${sourceX} ${sourceY} V ${y - down * r} Q ${sourceX} ${y} ${sourceX + dx * r} ${y} H ${targetX - dx * r} Q ${targetX} ${y} ${targetX} ${y + up * r} V ${targetY}`}
    />
  )
}
const edgeTypes = { child: ChildEdge, couple: CoupleEdge }

interface Props {
  doc: TreeDoc
  /** The ringed card; null in mahram or waris before anyone is picked. */
  viewpoint: string | null
  /** Optional badge per person (mahram status, or waris share). */
  badges: Record<string, BadgeInfo>
  labels: Record<string, string>
  selected: string | null
  onSelect: (id: string | null) => void
  collapsed: Set<string>
  onToggle: (id: string) => void
  /** Show + buttons on the selected card. */
  building: boolean
  onOpen: (id: string) => void
  onCenter: () => void
}

export function Canvas({ doc, viewpoint, badges, labels, selected, onSelect, collapsed, onToggle, building, onOpen, onCenter }: Props) {
  const { t } = useTranslation()
  const placed = useMemo(
    () => ({
      doc,
      l: layout(doc, collapsed),
      // What each fold hides on its own, to tell a card which folds took its parents away.
      folds: [...collapsed].map((key) => ({ key, hides: hiddenBy(doc, new Set([key])) })),
    }),
    [doc, collapsed],
  )
  const flow = useReactFlow()

  // The card that was just deselected keeps its buttons for as long as they take to shrink away (styles.css).
  // Things that just went away stay a moment longer, so they can animate out (styles.css): the badges of
  // a mode switched off, and the buttons of a card just deselected. Worked out during render, not in an
  // effect, so they never leave the page for a frame in between (they'd come back already hidden).
  const [goneBadges, setGoneBadges] = useState<Record<string, BadgeInfo>>({})
  const [shownBadges, setShownBadges] = useState(badges)
  if (badges !== shownBadges) {
    setShownBadges(badges)
    const gone = Object.fromEntries(Object.entries(shownBadges).filter(([id]) => !badges[id]).map(([id, b]) => [id, { ...b, leaving: true }]))
    if (Object.keys(gone).length || Object.keys(goneBadges).length) setGoneBadges(gone)
  }
  useEffect(() => {
    if (!Object.keys(goneBadges).length) return
    const timer = setTimeout(() => setGoneBadges({}), 200)
    return () => clearTimeout(timer)
  }, [goneBadges])

  const [leaving, setLeaving] = useState<string | null>(null)
  const [shownSelected, setShownSelected] = useState(selected)
  if (selected !== shownSelected) {
    setShownSelected(selected)
    setLeaving(shownSelected) // in any mode: the fold-up chevron shows on the selected card everywhere
  }
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(null), 250)
    return () => clearTimeout(timer)
  }, [leaving])

  // Folding re-arranges the tree. To keep the clicked card where it was, the whole tree is
  // moved by an offset (not the camera, which would drag the dotted background along).
  const anchor = useRef<{ id: string; x: number; y: number } | null>(null)
  const offsetRef = useRef({ x: 0, y: 0 })
  const toggle = useCallback(
    (key: string, anchorId?: string) => {
      const l = placed.l
      const at = (id: string) => l.people.find((p) => p.id === id)
      let id = anchorId
      if (!id && doc.unions[key]) {
        // A marriage dot: keep the spouse nearest to it.
        const dot = l.unions.find((u) => u.id === key)
        const [a, b] = doc.unions[key].partners.map(at)
        id = a && b && dot && Math.abs(b.x + CARD.w / 2 - dot.x) < Math.abs(a.x + CARD.w / 2 - dot.x) ? b.id : (a ?? b)?.id
      }
      const p = id ? at(id) : undefined
      const off = offsetRef.current
      anchor.current = p ? { id: p.id, x: p.x + off.x, y: p.y + off.y } : null // where it is on the canvas now
      onToggle(key)
    },
    [placed, doc, onToggle],
  )
  // Computed while rendering the new layout, so the shift lands in the same frame as the fold.
  const offset = useMemo(() => {
    const was = anchor.current
    const now = was && placed.l.people.find((p) => p.id === was.id)
    if (was && now) offsetRef.current = { x: was.x - now.x, y: was.y - now.y }
    anchor.current = null
    return offsetRef.current
  }, [placed])
  const first = useRef(true)
  useEffect(() => {
    if (!first.current) return
    first.current = false
    // At 100%, centred across on the root and up and down on their own line (grandparents to children),
    // so no row opens cut off at the top. Fitting the whole line would zoom out: grandparents sit far apart.
    const us = Object.values(doc.unions)
    const parents = (ids: string[]) => us.filter((u) => u.children.some((c) => ids.includes(c))).flatMap((u) => u.partners)
    const up = parents([doc.rootId])
    const kids = us.filter((u) => u.partners.includes(doc.rootId)).flatMap((u) => u.children)
    const ids = [...new Set([doc.rootId, ...up, ...parents(up), ...kids])]
    requestAnimationFrame(() => {
      const root = flow.getNodesBounds([doc.rootId])
      const line = flow.getNodesBounds(ids)
      flow.setCenter(root.x + root.width / 2, line.y + line.height / 2, { zoom: 1 })
    })
  }, [flow, doc.rootId])

  const nodes = useMemo((): (PersonNodeT | UnionNodeT)[] => {
    const d = placed.doc
    // The folds (other than `own`) that hide any of `people`, for a marker that opens them.
    const foldedBy = (people: string[], own: (key: string) => boolean): Folded | null => {
      const folds = placed.folds.filter((f) => !own(f.key) && people.some((r) => f.hides.has(r)))
      if (!folds.length) return null
      // Name the fold: the person folded upward, or the couple folded down.
      const subject = (key: string) => (key.startsWith('up:') ? [key.slice(3)] : (d.unions[key]?.partners ?? []))
      const at = subject(folds[0].key).map((p) => d.people[p]?.name ?? t('unknown')).join(' & ')
      return { keys: folds.map((f) => f.key), at, count: new Set(folds.flatMap((f) => [...f.hides])).size }
    }
    return [
      ...placed.l.people.map(
        (p): PersonNodeT => ({
          id: p.id,
          type: 'person',
          position: { x: p.x + offset.x, y: p.y + offset.y },
          // Fixed size, so React Flow never has to re-measure (and briefly hide) a card when it changes.
          width: CARD.w,
          height: CARD.h,
          zIndex: p.id === selected ? 10 : 0,
          data: {
            person: d.people[p.id],
            badge: badges[p.id] ?? goneBadges[p.id],
            label: labels[p.id] ?? '',
            isViewpoint: p.id === viewpoint,
            selected: p.id === selected,
            building: building && (p.id === selected || p.id === leaving),
            leaving: p.id === leaving && p.id !== selected,
            // The fold-up button shows on the selected card (and the one just deselected, while it
            // shrinks away), and stays (as +N) once folded.
            upHides: p.id === selected || p.id === leaving || collapsed.has(upKey(p.id)) ? hiddenAbove(d, p.id).size : 0,
            upCollapsed: collapsed.has(upKey(p.id)),
            parentsHiddenBy: foldedBy(ops.parentUnion(d, p.id)?.partners ?? [], (k) => k === upKey(p.id)),
            onToggle: toggle,
          },
        }),
      ),
      // A couple without children has no dot: one line runs straight from spouse to spouse.
      ...placed.l.unions.filter((u) => d.unions[u.id].children.length).map(
        (u): UnionNodeT => ({
          id: u.id,
          type: 'union',
          position: { x: u.x + offset.x, y: u.y + offset.y },
          width: 10,
          height: 10,
          selectable: false,
          zIndex: 5, // above cards, so the toggle's hit area is never covered
          data: {
            hides: d.unions[u.id].children.length ? hiddenBy(d, new Set([u.id])).size : 0,
            collapsed: collapsed.has(u.id),
            foldedElsewhere: foldedBy(d.unions[u.id].children, (k) => k === u.id),
            anchor: d.unions[u.id].partners[0],
            onToggle: toggle,
          },
        }),
      ),
    ]
  }, [placed, offset, viewpoint, badges, goneBadges, labels, selected, leaving, collapsed, toggle, building, t])

  // Right angles only: a spouse goes down then sideways into the marriage dot; children hang below it.
  const edges = useMemo((): Edge[] => {
    const px = Object.fromEntries(placed.l.people.map((p) => [p.id, p.x + CARD.w / 2]))
    const ux = Object.fromEntries(placed.l.unions.map((u) => [u.id, u.x + 5])) // dot centre (10px dot)
    const sideUnion = new Set(placed.l.unions.filter((u) => u.side).map((u) => u.id))
    const enter = (p: number, u: number) => (Math.abs(p - u) < 6 ? 't' : p < u ? 'l' : 'r')
    const d = placed.doc
    const childless = (unionId: string) => !d.unions[unionId].children.length
    const couples: Edge[] = placed.l.unions
      .filter((u) => childless(u.id))
      .map((u) => {
        const [a, b] = [...d.unions[u.id].partners].sort((p, q) => px[p] - px[q])
        const side = sideUnion.has(u.id)
        return {
          id: `couple-${u.id}`,
          source: a,
          target: b,
          sourceHandle: side ? 'sr' : undefined,
          targetHandle: side ? 'tl' : 'tb',
          type: side ? 'straight' : 'couple',
          data: { y: u.y + 5 + offset.y }, // where the dot would be: the line's lane
          className: d.unions[u.id].status === 'divorced' ? 'partner divorced' : 'partner',
        }
      })
    return [...couples, ...placed.l.edges.filter((e) => !(e.kind === 'partner' && childless(e.target))).map((e) => {
      const partner = e.kind === 'partner'
      const flat = partner && sideUnion.has(e.target)
      const leftOfDot = px[e.source] < ux[e.target]
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: flat ? (leftOfDot ? 'sr' : 'sl') : undefined,
        targetHandle: flat ? (leftOfDot ? 'l' : 'r') : partner ? enter(px[e.source], ux[e.target]) : undefined,
        type: flat ? 'straight' : partner ? 'smoothstep' : 'child',
        pathOptions: partner && !flat ? { borderRadius: LINE_RADIUS } : undefined,
        data: e.barY === undefined ? undefined : { barY: e.barY + offset.y },
        className: e.divorced ? `${e.kind} divorced` : e.kind,
      }
    })]
  }, [placed, offset])

  const wrap = useRef<HTMLDivElement>(null)
  return (
    <div className="canvas" ref={wrap}>
    <ZoomVar target={wrap} />
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      edgesFocusable={false}
      onNodeClick={(_, n) => n.type === 'person' && onSelect(n.id)}
      onNodeDoubleClick={(_, n) => n.type === 'person' && onOpen(n.id)}
      onPaneClick={() => onSelect(null)}
      zoomOnDoubleClick={false}
      minZoom={0.1}
    >
      {/* React Flow draws each dot half a cell in, plus its radius; offsetting by the radius puts
          the dots exactly between grid lines, so lines run midway between them, and the line
          through a card's middle runs along a row of dots. */}
      <Background gap={GRID} size={DOT_SIZE} offset={DOT_SIZE / 2} />
      {/* Our own buttons with Lucide icons: React Flow's built-in zoom and fit icons are filled
          shapes and don't match the stroked icons used everywhere else. */}
      <Controls showZoom={false} showFitView={false} showInteractive={false} position="bottom-right">
        <ControlButton onClick={() => flow.zoomIn()} title={t('app.zoomIn')} aria-label={t('app.zoomIn')}>
          <Plus />
        </ControlButton>
        <ControlButton onClick={() => flow.zoomOut()} title={t('app.zoomOut')} aria-label={t('app.zoomOut')}>
          <Minus />
        </ControlButton>
        <ControlButton onClick={() => flow.fitView()} title={t('app.fitView')} aria-label={t('app.fitView')}>
          <Maximize />
        </ControlButton>
        <ControlButton onClick={onCenter} title={t('app.centerOnViewpoint')} aria-label={t('app.centerOnViewpoint')}>
          <Locate />
        </ControlButton>
      </Controls>
    </ReactFlow>
    </div>
  )
}

/** Below this zoom the selection's buttons are hidden (styles.css), and build mode says to zoom in. */
export const FAR_ZOOM = 0.4
/** How far the selection ring reaches outside a card: 2px gap + 3px ring (.card.selected in styles.css). */
const RING = 5

/**
 * Puts the zoom on the canvas as --zoom, and marks it `far` when zoomed out too far for the
 * selection's buttons to be useful, so CSS can size or hide them. Its own component, so only
 * it re-renders while zooming, not the whole canvas.
 */
function ZoomVar({ target }: { target: React.RefObject<HTMLDivElement | null> }) {
  const zoom = useStore((s) => s.transform[2])
  useEffect(() => {
    target.current?.style.setProperty('--zoom', String(zoom))
    target.current?.classList.toggle('far', zoom < FAR_ZOOM)
  }, [zoom, target])
  return null
}
