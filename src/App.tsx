import { useEffect, useMemo, useReducer, useState } from 'react'
import { useReactFlow } from '@xyflow/react'
import { useTranslation } from 'react-i18next'
import type { Gender, TreeDoc } from './model/types'
import { createTree, type Result } from './model/ops'
import { parseTree } from './model/io'
import { LANGUAGES, setLanguage, type Language } from './i18n'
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
  const { t, i18n } = useTranslation()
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
      setToast(t('app.saveFailed'))
    }
  }, [doc])

  useEffect(() => {
    document.title = t('app.title')
  }, [t, i18n.language])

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
        { text: show(h.share), tip: t('waris.roleAndBasis', { role: t(`role_${h.role}`), basis: t(`basis_${h.basis}`) }), tone: 'accent' },
      ])
      const out = warisResult.blocked.map((b) => [
        b.id,
        {
          text: t(b.reason === 'not-muslim' ? 'app.badgeExcluded' : b.reason === 'nothing-left' ? 'app.badgeNothingLeft' : 'app.badgeBlocked'),
          tip: b.reason === 'blocked' ? (b.by ? t('blocked_blocked', { by: doc!.people[b.by].name ?? t('unknown') }) : t('blocked_blocked_nobody')) : t(`blocked_${b.reason}`),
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
        return [id, { text: t(`mahram_${m.status}`), tip: m.basis ? t('app.mahramTip', { who, basis: t(`basis_${m.basis}`) }) : who, tone: tone[m.status] }]
      }),
    )
  }, [warisOn, warisResult, doc, perspective, showMahram, rels, t])
  const labels = useMemo(
    () => Object.fromEntries(Object.entries(rels).map(([id, r]) => [id, label(t, r[0])])),
    [rels, t],
  )

  if (!doc) return <Start onCreate={(name, g) => dispatch({ type: 'commit', doc: createTree(name, g) })} />

  const apply = (r: Result) => {
    if ('error' in r) return setToast(t(r.error, r.params))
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
    a.download = t('app.exportFileName')
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importJson = async (file: File) => {
    const next = parseTree(await file.text())
    if (!next) return setToast(t('app.importInvalid'))
    if (!confirm(t('app.importConfirm'))) return
    dispatch({ type: 'commit', doc: next })
    setSelected(null)
  }

  const nameOf = (id: string) => doc.people[id].name ?? t('unknown')
  const searchOptions = Object.keys(doc.people).map((id) => ({ id, text: t('app.searchOption', { name: nameOf(id), label: labels[id] }) }))

  return (
    <div className="app">
      <header className="toolbar">
        <input
          className="search"
          list="people"
          placeholder={t('app.search')}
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
        <span className="chip" title={t('app.viewingAsHint')}>
          {t('app.viewingAs')} <b>{nameOf(perspective!)}</b>
          {perspective !== doc.rootId && (
            <button aria-label={t('app.resetView')} onClick={() => setSavedPerspective(null)}>
              ×
            </button>
          )}
        </span>
        <button onClick={() => focusOn(perspective!)}>{t('app.centerOnViewpoint')}</button>
        <button aria-pressed={showMahram} className={showMahram ? 'on' : ''} onClick={() => setShowMahram(!showMahram)}>
          {t('app.mahram')}
        </button>
        <button onClick={() => flow.fitView({ duration: 400 })}>{t('app.fitAll')}</button>
        <button disabled={!h.past.length} onClick={() => dispatch({ type: 'undo' })}>
          {t('app.undo')}
        </button>
        <button disabled={!h.future.length} onClick={() => dispatch({ type: 'redo' })}>
          {t('app.redo')}
        </button>
        <button onClick={exportJson}>{t('app.export')}</button>
        <select
          className="lang"
          aria-label={t('app.language')}
          value={i18n.language}
          onChange={(e) => setLanguage(e.target.value as Language)}
        >
          {Object.entries(LANGUAGES).map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
        <label className="button">
          {t('app.import')}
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
  const { t } = useTranslation()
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
      <h1>{t('start.title')}</h1>
      <p>{t('start.intro')}</p>
      <label>
        {t('start.yourName')}
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <fieldset>
        <legend>{t('start.gender')}</legend>
        <label>
          <input type="radio" checked={gender === 'male'} onChange={() => setGender('male')} /> {t('start.male')}
        </label>
        <label>
          <input type="radio" checked={gender === 'female'} onChange={() => setGender('female')} /> {t('start.female')}
        </label>
      </fieldset>
      <button type="submit">{t('start.create')}</button>
    </form>
  )
}
