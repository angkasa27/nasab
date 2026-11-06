import { useEffect, useMemo, useReducer, useState } from 'react'
import { useReactFlow } from '@xyflow/react'
import { useTranslation } from 'react-i18next'
import type { Gender, TreeDoc } from './model/types'
import { createTree, type Result } from './model/ops'
import { parseTree } from './model/io'
import { label, relationships, resolvePerspective } from './model/kinship'
import { mahram } from './model/mahram'
import { leavesNoInheritance, waris, type Answers, type Madhhab } from './model/faraid'
import { show } from './model/fraction'
import { WarisPanel } from './components/WarisPanel'
import type { BadgeInfo } from './components/Badge'
import { Canvas } from './components/Canvas'
import { Panel } from './components/Panel'

const KEY = 'family-tree'

interface History {
  past: TreeDoc[]
  present: TreeDoc | null
  future: TreeDoc[]
}
type Action = { type: 'commit'; doc: TreeDoc } | { type: 'undo' } | { type: 'redo' }

function reducer(h: History, a: Action): History {
  if (a.type === 'commit')
    return { past: h.present ? [...h.past, h.present].slice(-100) : h.past, present: a.doc, future: [] }
  if (a.type === 'undo' && h.past.length)
    return { past: h.past.slice(0, -1), present: h.past.at(-1)!, future: h.present ? [h.present, ...h.future] : h.future }
  if (a.type === 'redo' && h.future.length)
    return { past: h.present ? [...h.past, h.present] : h.past, present: h.future[0], future: h.future.slice(1) }
  return h
}

/** useState that also persists to localStorage (best effort: works without storage too). */
function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : (JSON.parse(raw) as T)
    } catch {
      return initial
    }
  })
  const set = (v: T) => {
    setValue(v)
    try {
      localStorage.setItem(key, JSON.stringify(v))
    } catch {
      /* storage unavailable: keep it for this visit only */
    }
  }
  return [value, set] as const
}

function load(): TreeDoc | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? parseTree(raw) : null
  } catch {
    return null
  }
}

export function App() {
  const { t } = useTranslation()
  const [h, dispatch] = useReducer(reducer, null, () => ({ past: [], present: load(), future: [] }))
  const doc = h.present
  const [selected, setSelected] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [toast, setToast] = useState<string | null>(null)
  const flow = useReactFlow()
  // Whose point of view the labels (and mahram badges) use. A viewing preference, so it lives
  // in this browser only, not in the tree file.
  const [savedPerspective, setSavedPerspective] = useStored<string | null>('family-tree:perspective', null)
  const perspective = doc ? resolvePerspective(doc, savedPerspective) : null

  useEffect(() => {
    try {
      if (doc) localStorage.setItem(KEY, JSON.stringify(doc))
    } catch {
      setToast('Could not save to this browser. Use Export to keep a copy.')
    }
  }, [doc])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(id)
  }, [toast])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
      if (e.target instanceof HTMLInputElement) return
      e.preventDefault()
      dispatch({ type: e.shiftKey ? 'redo' : 'undo' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const rels = useMemo(() => (doc && perspective ? relationships(doc, perspective) : {}), [doc, perspective])
  const [showMahram, setShowMahram] = useStored('family-tree:mahram', true)
  // Waris calculator: who for, the user's answers to "who died first?", and the result.
  const [warisFor, setWarisFor] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Answers>({})
  const [madhhab, setMadhhab] = useStored<Madhhab>('family-tree:madhhab', 'syafii')
  const warisOn = !!(doc && warisFor && doc.people[warisFor])
  const warisResult = useMemo(
    () => (warisOn && !leavesNoInheritance(doc!.people[warisFor!].name) ? waris(doc!, warisFor!, answers, madhhab) : null),
    [warisOn, doc, warisFor, answers, madhhab],
  )
  const warisRels = useMemo(() => (warisOn ? relationships(doc!, warisFor!) : {}), [warisOn, doc, warisFor])

  const badges = useMemo((): Record<string, BadgeInfo> => {
    // While the calculator is open, cards show shares instead of mahram status.
    if (warisOn) {
      if (!warisResult) return {}
      const heirs = warisResult.heirs.map((h) => [
        h.id,
        { text: show(h.share), tip: `${t(`role_${h.role}`)} · ${t(`basis_${h.basis}`)}`, tone: 'accent' },
      ])
      const out = warisResult.blocked.map((b) => [
        b.id,
        {
          text: b.reason === 'not-muslim' ? 'Excluded' : b.reason === 'nothing-left' ? 'Nothing left' : 'Blocked',
          tip: b.reason === 'blocked' ? (b.by ? t('blocked_blocked', { by: doc!.people[b.by].name ?? 'Unknown' }) : t('blocked_blocked_nobody')) : t(`blocked_${b.reason}`),
          tone: 'muted',
        },
      ])
      return Object.fromEntries([...out, ...heirs]) as Record<string, BadgeInfo>
    }
    if (!doc || !perspective || !showMahram) return {}
    const tone = { mahram: 'good', 'non-mahram': 'muted', 'cannot-marry-now': 'warn' } as const
    return Object.fromEntries(
      Object.entries(mahram(doc, perspective)).map(([id, m]) => {
        const who = rels[id]?.[0] ? label(t, rels[id][0]) : ''
        return [id, { text: t(`mahram_${m.status}`), tip: m.basis ? `${who} (${t(`basis_${m.basis}`)})` : who, tone: tone[m.status] }]
      }),
    )
  }, [warisOn, warisResult, doc, perspective, showMahram, rels, t])
  const labels = useMemo(
    () => Object.fromEntries(Object.entries(rels).map(([id, r]) => [id, label(t, r[0])])),
    [rels, t],
  )

  if (!doc) return <Start onCreate={(name, g) => dispatch({ type: 'commit', doc: createTree(name, g) })} />

  const apply = (r: Result) => {
    if ('error' in r) return setToast(r.error)
    dispatch({ type: 'commit', doc: r.doc })
    if (r.focus) setSelected(r.focus)
  }

  const focusOn = (id: string) => {
    setSelected(id)
    flow.fitView({ nodes: [{ id }], maxZoom: 1.2, duration: 400 })
  }

  const exportJson = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }))
    a.download = 'family-tree.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importJson = async (file: File) => {
    const next = parseTree(await file.text())
    if (!next) return setToast("That file isn't a family tree export.")
    if (!confirm('Replace the current tree with this file? (You can undo.)')) return
    dispatch({ type: 'commit', doc: next })
    setSelected(null)
  }

  const nameOf = (id: string) => doc.people[id].name ?? 'Unknown'
  const searchOptions = Object.keys(doc.people).map((id) => ({ id, text: `${nameOf(id)} (${labels[id]})` }))

  return (
    <div className="app">
      <header className="toolbar">
        <input
          className="search"
          list="people"
          placeholder="Search…"
          onChange={(e) => {
            const hit = searchOptions.find((o) => o.text === e.target.value)
            if (hit) {
              focusOn(hit.id)
              e.target.value = ''
            }
          }}
        />
        <datalist id="people">
          {searchOptions.map((o) => (
            <option key={o.id} value={o.text} />
          ))}
        </datalist>
        <span className="chip" title="Labels are relative to this person">
          Viewing as: <b>{nameOf(perspective!)}</b>
          {perspective !== doc.rootId && (
            <button aria-label="Back to the default view" onClick={() => setSavedPerspective(null)}>
              ×
            </button>
          )}
        </span>
        <button onClick={() => focusOn(perspective!)}>Center on viewpoint</button>
        <button aria-pressed={showMahram} className={showMahram ? 'on' : ''} onClick={() => setShowMahram(!showMahram)}>
          Mahram
        </button>
        <button onClick={() => flow.fitView({ duration: 400 })}>Fit all</button>
        <button disabled={!h.past.length} onClick={() => dispatch({ type: 'undo' })}>
          Undo
        </button>
        <button disabled={!h.future.length} onClick={() => dispatch({ type: 'redo' })}>
          Redo
        </button>
        <button onClick={exportJson}>Export</button>
        <label className="button">
          Import
          <input
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) importJson(f)
            }}
          />
        </label>
      </header>
      <main>
        <Canvas
          doc={doc}
          viewpoint={perspective!}
          badges={badges}
          labels={labels}
          selected={selected}
          onSelect={setSelected}
          collapsed={collapsed}
          onToggle={(id) =>
            setCollapsed((s) => {
              const n = new Set(s)
              n.has(id) ? n.delete(id) : n.add(id)
              return n
            })
          }
        />
        {warisOn ? (
          <WarisPanel
            key={warisFor}
            doc={doc}
            deceasedId={warisFor!}
            result={warisResult}
            answers={answers}
            onAnswer={(id, a) => setAnswers((x) => ({ ...x, [id]: a }))}
            madhhab={madhhab}
            onMadhhab={setMadhhab}
            labelOf={(id) => (warisRels[id]?.[0] ? label(t, warisRels[id][0]) : '')}
            onClose={() => setWarisFor(null)}
          />
        ) : selected && doc.people[selected] && (
          <Panel
            key={selected}
            doc={doc}
            id={selected}
            rels={rels[selected] ?? []}
            apply={apply}
            viewpoint={perspective!}
            onViewFrom={(id) => setSavedPerspective(id)}
            onWaris={(id) => {
              setAnswers({})
              setWarisFor(id)
            }}
            onClose={() => setSelected(null)}
            onDeleted={() => setSelected(null)}
          />
        )}
      </main>
      {toast && (
        <div className="toast" role="alert">
          {toast}
        </div>
      )}
    </div>
  )
}

function Start({ onCreate }: { onCreate: (name: string | null, g: Gender) => void }) {
  const [name, setName] = useState('')
  const [gender, setGender] = useState<Gender>('male')
  return (
    <form
      className="start"
      onSubmit={(e) => {
        e.preventDefault()
        onCreate(name.trim() || null, gender)
      }}
    >
      <h1>Family Tree</h1>
      <p>Start with yourself. Then click your card to add relatives.</p>
      <label>
        Your name
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <fieldset>
        <legend>Gender</legend>
        <label>
          <input type="radio" checked={gender === 'male'} onChange={() => setGender('male')} /> Male
        </label>
        <label>
          <input type="radio" checked={gender === 'female'} onChange={() => setGender('female')} /> Female
        </label>
      </fieldset>
      <button type="submit">Create tree</button>
    </form>
  )
}
