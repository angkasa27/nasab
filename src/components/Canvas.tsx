import { memo, useEffect, useMemo, useRef } from 'react'
import {
  Background,
  BaseEdge,
  Controls,
  getSmoothStepPath,
  Handle,
  Position,
  ReactFlow,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import type { Person, TreeDoc } from '../model/types'
import { canCollapse } from '../model/ops'
import { useTranslation } from 'react-i18next'
import { CARD, layout } from '../layout/layout'
import { Badge, type BadgeInfo } from './Badge'

type PersonData = {
  person: Person
  badge?: BadgeInfo
  label: string
  isViewpoint: boolean
  selected: boolean
  canCollapse: boolean
  collapsed: boolean
  onToggle: (id: string) => void
}
type PersonNodeT = Node<PersonData, 'person'>
type UnionNodeT = Node<Record<string, never>, 'union'>

const year = (d: Person['birth']) => d?.year ?? '?'

const PersonCard = memo(({ data }: NodeProps<PersonNodeT>) => {
  const { t } = useTranslation()
  const p = data.person
  const years = p.birth || p.death ? `${year(p.birth)} – ${p.death ? year(p.death) : p.deceased ? '?' : ''}` : ''
  return (
    <div className={`card ${p.gender} ${data.isViewpoint ? 'me' : ''} ${data.selected ? 'selected' : ''} ${p.name ? '' : 'unknown'} ${p.deceased ? 'deceased' : ''}`}>
      <Handle type="target" position={Position.Top} />
      <div className="name">
        {p.name ?? t('unknown')}
      </div>
      <div className="rel">{data.label}</div>
      {(years || p.deceased) && (
        <div className="years">
          {years}
          {p.deceased && <span className="tag">{t('deceased', { context: p.gender })}</span>}
        </div>
      )}
      {data.badge && <Badge info={data.badge} />}
      {data.canCollapse && (
        <button
          className="collapse"
          title={t(data.collapsed ? 'canvas.showDescendants' : 'canvas.hideDescendants')}
          onClick={(e) => {
            e.stopPropagation()
            data.onToggle(p.id)
          }}
        >
          {data.collapsed ? '+' : '−'}
        </button>
      )}
      <Handle type="source" position={Position.Bottom} />
      <Handle type="source" id="sl" position={Position.Left} />
      <Handle type="source" id="sr" position={Position.Right} />
    </div>
  )
})

const UnionDot = memo(() => (
  <div className="union">
    <Handle type="target" id="t" position={Position.Top} />
    <Handle type="target" id="l" position={Position.Left} />
    <Handle type="target" id="r" position={Position.Right} />
    <Handle type="source" position={Position.Bottom} />
  </div>
))

const nodeTypes = { person: PersonCard, union: UnionDot }

/** Children's line: the horizontal bar sits just above the children, below every marriage bracket. */
function ChildEdge({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps) {
  const centerY = (data?.barY as number | undefined) ?? targetY - 24
  const [path] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 0, centerY })
  return <BaseEdge path={path} />
}
const edgeTypes = { child: ChildEdge }

interface Props {
  doc: TreeDoc
  viewpoint: string
  /** Optional badge per person (mahram status, or waris share). */
  badges: Record<string, BadgeInfo>
  labels: Record<string, string>
  selected: string | null
  onSelect: (id: string | null) => void
  collapsed: Set<string>
  onToggle: (id: string) => void
}

export function Canvas({ doc, viewpoint, badges, labels, selected, onSelect, collapsed, onToggle }: Props) {
  const placed = useMemo(() => ({ doc, l: layout(doc, collapsed) }), [doc, collapsed])
  const flow = useReactFlow()
  const first = useRef(true)
  useEffect(() => {
    if (!first.current) return
    first.current = false
    requestAnimationFrame(() => flow.fitView({ nodes: [{ id: doc.rootId }], maxZoom: 1 }))
  }, [flow, doc.rootId])

  const nodes = useMemo((): (PersonNodeT | UnionNodeT)[] => {
    const d = placed.doc
    return [
      ...placed.l.people.map(
        (p): PersonNodeT => ({
          id: p.id,
          type: 'person',
          position: { x: p.x, y: p.y },
          data: {
            person: d.people[p.id],
            badge: badges[p.id],
            label: labels[p.id] ?? '',
            isViewpoint: p.id === viewpoint,
            selected: p.id === selected,
            canCollapse: canCollapse(d, p.id),
            collapsed: collapsed.has(p.id),
            onToggle,
          },
        }),
      ),
      ...placed.l.unions.map((u): UnionNodeT => ({ id: u.id, type: 'union', position: { x: u.x, y: u.y }, data: {}, selectable: false })),
    ]
  }, [placed, viewpoint, badges, labels, selected, collapsed, onToggle])

  // Right angles only: a spouse goes down then sideways into the marriage dot; children hang below it.
  const edges = useMemo((): Edge[] => {
    const px = Object.fromEntries(placed.l.people.map((p) => [p.id, p.x + CARD.w / 2]))
    const ux = Object.fromEntries(placed.l.unions.map((u) => [u.id, u.x + 5])) // dot centre (10px dot)
    const sideUnion = new Set(placed.l.unions.filter((u) => u.side).map((u) => u.id))
    const enter = (p: number, u: number) => (Math.abs(p - u) < 6 ? 't' : p < u ? 'l' : 'r')
    return placed.l.edges.map((e) => {
      const partner = e.kind === 'partner'
      const flat = partner && sideUnion.has(e.target)
      const leftOfDot = px[e.source] < ux[e.target]
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: flat ? (leftOfDot ? 'sr' : 'sl') : undefined,
        targetHandle: flat ? (leftOfDot ? 'l' : 'r') : partner ? enter(px[e.source], ux[e.target]) : undefined,
        type: flat ? 'straight' : partner ? 'step' : 'child',
        data: e.barY === undefined ? undefined : { barY: e.barY },
        className: e.divorced ? `${e.kind} divorced` : e.kind,
      }
    })
  }, [placed])

  return (
    <div className="canvas">
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      edgesFocusable={false}
      onNodeClick={(_, n) => n.type === 'person' && onSelect(n.id)}
      onPaneClick={() => onSelect(null)}
      minZoom={0.1}
    >
      <Background />
      <Controls showInteractive={false} />
    </ReactFlow>
    </div>
  )
}
