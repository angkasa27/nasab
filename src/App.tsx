import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { useReactFlow, useStore } from '@xyflow/react'
import { useTranslation } from 'react-i18next'
import type { Gender, TreeDoc } from './model/types'
import * as ops from './model/ops'
import { createTree, type Result } from './model/ops'
import { parseDoc, parseTree } from './model/io'
import { LANGUAGES, setLanguage, type Language } from './i18n'
import { label, relationships, resolvePerspective } from './model/kinship'
import { mahram } from './model/mahram'
import { leavesNoInheritance, waris, type Answers, type Madhhab } from './model/faraid'
import { show } from './model/fraction'
import { Logo, useFavicon } from './components/Logo'
import { NO_MONEY, WarisPanel, type Money } from './components/WarisPanel'
import type { BadgeInfo } from './components/Badge'
import { Canvas, EditorContext, FAR_ZOOM, type Editor } from './components/Canvas'
import { Panel } from './components/Panel'
import { SAVE_DEFAULTS, SaveDialog, type SaveOptions } from './components/SaveDialog'
import { Avatar } from './components/Canvas'
import { CARD, hiddenBy } from './layout/layout'
import { Button, Confirm, Hint, IconButton, Input, Menu, MenuGroup, MenuItem, MenuSeparator, Submenu, SearchBox, Segmented, Sheet, Tip, useToast } from './components/ui'
import { ArrowRight, BookOpen, Check, Download, Image, Eye, FilePlus, HeartHandshake, Languages, Mars, MoreHorizontal, Network, Palette, Redo2, Scale, Search, TriangleAlert, Undo2, Upload, User, Venus, X } from 'lucide-react'

type Mode = 'build' | 'mahram' | 'waris'
const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
const MODES = [
  { mode: 'build', icon: Network },
  { mode: 'mahram', icon: HeartHandshake },
  { mode: 'waris', icon: Scale },
] as const

const KEY = 'family-tree'
const NO_INPUTS = { answers: {}, money: NO_MONEY }

/**
 * The bundled sample trees, each fetched only when picked (they aren't part of the main bundle).
 * To add one: put its JSON in examples/ and add it here, with its name in both locales.
 */
const SAMPLES = [
  { key: 'indonesian', load: () => import('../examples/keluarga-indonesia.json') },
  { key: 'prophet', load: () => import('../examples/prophet-muhammad-family.json') },
] as const
type Sample = (typeof SAMPLES)[number]
const loadSample = async (s: Sample) => parseDoc(structuredClone((await s.load()).default))
/** Literal keys, so the translation test can check them. */
const sampleName = (t: (k: string) => string, s: Sample) => (s.key === 'indonesian' ? t('samples.indonesian') : t('samples.prophet'))
const SHEET_WIDTH = 360 // matches .ui-sheet-viewport.side in styles.css

interface History {
  past: TreeDoc[]
  present: TreeDoc | null
  future: TreeDoc[]
}
type Action = { type: 'commit'; doc: TreeDoc } | { type: 'new' } | { type: 'undo' } | { type: 'redo' }

function reducer(h: History, a: Action): History {
  if (a.type === 'commit')
    return { past: h.present ? [...h.past, h.present].slice(-100) : h.past, present: a.doc, future: [] }
  // Back to the start screen. The old tree stays in the past, so Undo after creating brings it back.
  if (a.type === 'new') return { past: h.present ? [...h.past, h.present] : h.past, present: null, future: [] }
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
  // No tree yet: the editor still shows, around an unsaved draft (one person, card hidden) with the start
  // form laid over where that card sits.
  const draft = useMemo(() => createTree(null, 'male'), [])
  const fresh = !h.present
  const doc = h.present ?? draft
  const latest = useRef(doc)
  latest.current = doc
  const [selected, setSelected] = useState<string | null>(null)
  // The details panel is open for the selected person.
  const [editing, setEditing] = useState(false)
  const importRef = useRef<HTMLInputElement>(null)
  const lastSheet = useRef<React.ReactNode>(null)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const toast = useToast()
  const setToast = (message: string) => toast(message, t('close'))
  // A tree waiting to replace the current one (from a file or the sample; null = a new tree), with the question to ask.
  const [saving, setSaving] = useState(false)
  const [saveOptions, setSaveOptions] = useStored<SaveOptions>('family-tree:save', SAVE_DEFAULTS)
  const [pendingImport, setPendingImport] = useState<{ doc: TreeDoc | null; title: string; confirm: string } | null>(null)
  const flow = useReactFlow()
  // Only re-renders when crossing the line, not on every zoom step.
  const zoomedFar = useStore((s) => s.transform[2] < FAR_ZOOM)
  // Whose point of view the labels (and mahram badges) use. A viewing preference, so it lives
  // in this browser only, not in the tree file.
  const [savedPerspective, setSavedPerspective] = useStored<string | null>('family-tree:perspective', null)
  const perspective = doc ? resolvePerspective(doc, savedPerspective) : null

  useEffect(() => {
    try {
      if (h.present) localStorage.setItem(KEY, JSON.stringify(h.present))
    } catch {
      setToast(t('app.saveFailed'))
    }
  }, [doc])

  useEffect(() => {
    document.title = t('app.title')
  }, [t, i18n.language])

  // Shortcuts need the latest state and functions; the listener calls whatever is here (set below, on each render).
  const onShortcut = useRef<(e: KeyboardEvent) => void>(() => {})
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onShortcut.current(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const rels = useMemo(() => (doc && perspective ? relationships(doc, perspective) : {}), [doc, perspective])
  const [mode, setMode] = useStored<Mode>('family-tree:mode', 'build')
  // On the root element, so the sheet, menus and dialogs (rendered in portals) take the mode's colours too.
  useEffect(() => {
    document.documentElement.dataset.mode = doc ? mode : 'build' // the start screen has no mode
  }, [mode, !!doc])
  useFavicon(fresh ? null : mode)
  // Card look: plain white cards with coloured avatars (default) or colour on the card.
  const [cards, setCards] = useStored<'color' | 'plain'>('family-tree:cards', 'plain')
  useEffect(() => {
    document.documentElement.dataset.cards = fresh ? 'plain' : cards // the start card is always plain
  }, [cards, fresh])
  // Mahram and waris each have their own picked person, separate from the build viewpoint, and none
  // until the user clicks someone (switching mode starts with nobody picked).
  const [mahramFor, setMahramFor] = useState<string | null>(null)
  const mahramOn = !!(mode === 'mahram' && doc && mahramFor && doc.people[mahramFor])
  const mahramRels = useMemo(() => (mahramOn ? relationships(doc!, mahramFor!) : {}), [mahramOn, doc, mahramFor])
  // Waris calculator: who for, the user's answers to "who died first?", and the result.
  const [warisFor, setWarisFor] = useState<string | null>(null)
  /** Phones: the waris drawer was closed but the deceased stays picked, so the shares show on a full-height tree. */
  const [warisHidden, setWarisHidden] = useState(false)
  // What was typed in (amounts, answers), kept per deceased for this visit: closing the sheet, a stray
  // click or picking someone else doesn't lose it. The calculator's reset button clears it.
  const [warisInputs, setWarisInputs] = useState<Record<string, { answers: Answers; money: Money }>>({})
  const inputs = (warisFor && warisInputs[warisFor]) || NO_INPUTS
  const answers = inputs.answers
  const setInputs = (patch: Partial<typeof inputs>) => setWarisInputs((all) => ({ ...all, [warisFor!]: { ...inputs, ...patch } }))
  // Closing the calculator by clicking empty canvas: the "click someone" hint waits for the sheet to
  // slide out (0.45s, .ui-sheet in styles.css) instead of appearing on top of it.
  const [hintAfterSheet, setHintAfterSheet] = useState(false)
  useEffect(() => {
    if (!hintAfterSheet) return
    const timer = setTimeout(() => setHintAfterSheet(false), 450)
    return () => clearTimeout(timer)
  }, [hintAfterSheet])
  const [madhhab, setMadhhab] = useStored<Madhhab>('family-tree:madhhab', 'syafii')
  const warisOn = !!(mode === 'waris' && doc && warisFor && doc.people[warisFor])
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
          text: t(b.reason === 'not-muslim' ? 'app.badgeExcluded' : b.reason === 'nothing-left' ? 'app.badgeNothingLeft' : b.reason === 'arham' ? 'app.badgeArham' : 'app.badgeBlocked'),
          tip: b.reason === 'blocked' ? (b.by ? t('blocked_blocked', { by: doc!.people[b.by].name ?? t('unknown') }) : t('blocked_blocked_nobody')) : t(`blocked_${b.reason}`),
          tone: 'muted',
        },
      ])
      const skipped = warisResult.skipped.map((id) => [
        id,
        { text: t('app.badgeLeftOut'), tip: t('app.badgeLeftOutTip'), tone: 'warn', icon: <TriangleAlert size={12} /> },
      ])
      return Object.fromEntries([...out, ...skipped, ...heirs]) as Record<string, BadgeInfo>
    }
    if (!mahramOn) return {}
    const tone = { mahram: 'good', 'non-mahram': 'muted', 'cannot-marry-now': 'warn' } as const
    return Object.fromEntries(
      Object.entries(mahram(doc!, mahramFor!)).map(([id, m]) => {
        const who = mahramRels[id]?.[0] ? label(t, mahramRels[id][0]) : ''
        return [id, { text: t(`mahram_${m.status}`), tip: m.basis ? t('app.mahramTip', { who, basis: t(`basis_${m.basis}`) }) : who, tone: tone[m.status] }]
      }),
    )
  }, [warisOn, warisResult, doc, mahramOn, mahramFor, mahramRels, t])
  // The person picked in mahram or waris anchors the view: the ring, and every label relative to them,
  // so the cards agree with the badges. Nobody picked there: no ring, labels stay relative to the build
  // viewpoint (still true for the family). The saved viewpoint is untouched by the other modes.
  const picked = warisOn ? warisFor! : mahramOn ? mahramFor! : null
  const viewpoint = mode === 'build' ? perspective! : picked
  const labels = useMemo(() => {
    const out = Object.fromEntries(Object.entries(warisOn ? warisRels : mahramOn ? mahramRels : rels).map(([id, r]) => [id, label(t, r[0])]))
    if (warisOn) out[warisFor!] = t('app.deceasedPerson')
    return out
  }, [warisOn, warisRels, warisFor, mahramOn, mahramRels, rels, t])


  /**
   * Pans so a card is in view, keeping the zoom. With the side sheet open, "in view" means left of it.
   * Without `center`, it only pans when the card is (partly) hidden.
   */
  const reveal = (id: string, sheetOpen: boolean, center = false) => {
    const node = flow.getInternalNode(id)
    if (!node) return
    const zoom = flow.getZoom()
    // On phones the sheet comes up from the bottom (70% of the height), elsewhere it sits on the right.
    const phone = innerWidth <= 640
    const sheetW = sheetOpen && !phone ? SHEET_WIDTH : 0
    const sheetH = sheetOpen && phone ? innerHeight * 0.7 : 0
    const { x, y } = node.internals.positionAbsolute
    const tl = flow.flowToScreenPosition({ x, y })
    const br = flow.flowToScreenPosition({ x: x + CARD.w, y: y + CARD.h })
    const top = document.querySelector('.toolbar')?.getBoundingClientRect().bottom ?? 0
    const visible = tl.x >= 0 && tl.y >= top && br.x <= innerWidth - sheetW && br.y <= innerHeight - sheetH
    if (!center && visible) return
    flow.setCenter(x + CARD.w / 2 + sheetW / 2 / zoom, y + CARD.h / 2 + sheetH / 2 / zoom, { zoom, duration: 300 })
  }

  /**
   * Opens the folds that hide `id` (say, the viewpoint, or a child just added to a folded
   * couple), so going to someone never lands on nothing. True if anything was opened.
   */
  const unfoldFor = (d: TreeDoc, id: string) => {
    const hiding = [...collapsed].filter((k) => hiddenBy(d, new Set([k])).has(id))
    if (hiding.length) setCollapsed((s) => new Set([...s].filter((k) => !hiding.includes(k))))
    return hiding.length > 0
  }

  const apply = (r: Result, edit = false) => {
    if ('error' in r) return setToast(t(r.error, r.params))
    dispatch({ type: 'commit', doc: r.doc })
    if (r.focus) {
      unfoldFor(r.doc, r.focus)
      setSelected(r.focus)
      // Center the new person once the layout has placed them.
      const id = r.focus
      setTimeout(() => reveal(id, edit, true), 50)
    }
    if (edit) setEditing(true)
  }
  const editor: Editor = {
    doc,
    apply,
    edit: (id) => {
      setSelected(id)
      setEditing(true)
      reveal(id, true)
    },
    start: fresh && mode === 'build' ? (
      <Start
        onCreate={(name, g) => {
          const next = createTree(name, g)
          dispatch({ type: 'commit', doc: next })
          setSelected(next.rootId) // your card comes up selected, with its + buttons
        }}
        onSample={(s) => openSample(s)}
        onOpen={() => importRef.current?.click()}
      />
    ) : undefined,
  }

  // A click means something different in each mode: select to build, pick whose mahram, pick whose waris.
  const onSelect = (id: string | null) => {
    if (fresh) return // the draft card isn't a person yet
    setSelected(id)
    // Clicking empty canvas closes the sheet in either mode: the details panel, or the waris calculator.
    if (!id) {
      setEditing(false)
      if (warisOn) setHintAfterSheet(true)
      setWarisFor(null)
      setMahramFor(null)
      return
    }
    if (mode === 'mahram') setMahramFor(id)
    if (mode === 'waris') {
      setWarisFor(id)
      setWarisHidden(false) // tapping a card (the same one too) brings the drawer back
    }
  }

  // Each mode has its own "active" person (the selection, the viewpoint, the deceased), so a selection
  // made in one mode would show as a second highlight in the next: switching starts clean.
  const switchMode = (m: Mode) => {
    setMode(m)
    setSelected(null)
    setEditing(false)
    setMahramFor(null)
    setWarisFor(null)
  }
  /** The chip's x in mahram or waris: back to nobody picked. */
  const unpick = () => {
    setSelected(null)
    setMahramFor(null)
    setWarisFor(null)
  }

  /** Deletes a person right away; the toast offers Undo instead of asking first. */
  const remove = (id: string) => {
    const r = ops.deletePerson(doc, id)
    if ('error' in r) return setToast(t(r.error, r.params))
    dispatch({ type: 'commit', doc: r.doc })
    setSelected(null)
    setEditing(false)
    toast(t('app.deleted', { name: nameOf(id) }), t('close'), {
      label: t('app.undo'),
      // A plain undo would revert whatever came last, which may be a later edit, not this delete.
      onClick: () => (latest.current === r.doc ? dispatch({ type: 'undo' }) : setToast(t('app.undoStale'))),
    })
  }
  onShortcut.current = (e) => {
    const el = e.target as HTMLElement
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el.isContentEditable) return
    const mod = e.metaKey || e.ctrlKey
    const k = e.key.toLowerCase()
    if (mod && (k === 'z' || k === 'y')) {
      e.preventDefault()
      return dispatch({ type: e.shiftKey || k === 'y' ? 'redo' : 'undo' }) // Ctrl+Y: Windows' redo
    }
    // The rest are single keys, and not while a menu or dialog is taking them, or on the start screen
    if (mod || e.altKey || fresh || el.closest('[role=menu],[role=dialog],[role=alertdialog],[role=listbox]')) return
    // Delete/Backspace removes the selected card, but only while the tree has focus (not a toolbar button).
    if ((k === 'delete' || k === 'backspace') && (el === document.body || el.closest('.react-flow'))) {
      e.preventDefault()
      if (mode === 'build' && selected && doc.people[selected] && selected !== doc.rootId) remove(selected)
    } else if (k === 'escape') onSelect(null) // deselect, close the panel, unpick
    else if (k === '/') {
      e.preventDefault()
      document.querySelector<HTMLInputElement>('.toolbar .search input')?.focus()
    } else if (MODES[+k - 1]) switchMode(MODES[+k - 1].mode)
  }
  /** "Undo (Ctrl+Z)", or "Undo (⌘Z)" on a Mac */
  const withKeys = (label: string, keys: string) => `${label} (${isMac ? keys.replace('Ctrl+Shift+', '⇧⌘').replace('Ctrl+', '⌘') : keys})`

  const focusOn = (id: string) => {
    setSelected(id)
    const go = () => flow.fitView({ nodes: [{ id }], maxZoom: 1.2, duration: 400 })
    // A folded-away card has to be laid out again before the view can go to it.
    if (unfoldFor(doc, id)) setTimeout(go, 50)
    else go()
  }

  // "Rizky Pratama's family tree - Nasab", after the Build viewpoint (you), not whoever mahram or waris picked.
  const fileName = (ext: string) => {
    const name = perspective ? doc.people[perspective].name : undefined
    return `${(name ? t('app.fileName', { name }) : t('app.fileNameUntitled')).replace(/[\\/:*?"<>|]/g, '')}.${ext}`
  }

  const exportJson = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }))
    a.download = fileName('json')
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importJson = async (file: File) => {
    const next = parseTree(await file.text())
    if (!next) return setToast(t('app.importInvalid'))
    replace(next, t('app.importConfirm'), t('app.import'))
  }
  /** A different tree (or the start form): the view starts from its root, like on first load. */
  const centreOn = (id: string) => setTimeout(() => flow.fitView({ nodes: [{ id }], maxZoom: 1, duration: 300 }), 50)
  /** Opens another tree: right away when there's none yet, otherwise after asking. */
  const replace = (next: TreeDoc, title: string, confirm: string) => {
    if (!fresh) return setPendingImport({ doc: next, title, confirm })
    dispatch({ type: 'commit', doc: next })
    centreOn(next.rootId)
  }
  const openSample = async (s: Sample) => {
    const sample = await loadSample(s)
    if (sample) replace(sample, t('app.sampleConfirm', { name: sampleName(t, s) }), t('app.load'))
  }
  // Arriving from the landing page: its start form sends ?name=…&gender=….
  // Handled once, then dropped from the address so a reload doesn't repeat it.
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const name = q.get('name')?.trim()
    if (name) {
      const next = createTree(name, q.get('gender') === 'female' ? 'female' : 'male')
      replace(next, t('app.newConfirm'), t('app.newTree'))
      setSelected(next.rootId)
      history.replaceState(null, '', location.pathname)
    }
  }, [])

  const nameOf = (id: string) => doc.people[id].name ?? t('unknown')
  const people = fresh ? [] : Object.keys(doc.people)

  const panelOpen = mode === 'build' && editing && !!selected && !!doc.people[selected]
  const sheetBody = warisOn ? (
    <WarisPanel
      key={warisFor}
      doc={doc}
      deceasedId={warisFor!}
      result={warisResult}
      answers={answers}
      onAnswer={(id, a) => setInputs({ answers: { ...answers, [id]: a } })}
      money={inputs.money}
      onMoney={(money) => setInputs({ money })}
      onReset={() => setWarisInputs(({ [warisFor!]: _, ...rest }) => rest)}
      madhhab={madhhab}
      onMadhhab={setMadhhab}
      labelOf={(id) => (warisRels[id]?.[0] ? label(t, warisRels[id][0]) : '')}
      onClose={() => closeSheet()}
    />
  ) : panelOpen ? (
    <Panel
      key={selected}
      doc={doc}
      id={selected!}
      rels={rels[selected!] ?? []}
      apply={apply}
      viewpoint={perspective!}
      onViewFrom={(id) => setSavedPerspective(id)}
      onSelect={focusOn}
      onClose={() => setEditing(false)}
      onDelete={remove}
    />
  ) : null
  // Keep showing the last content while the sheet animates closed.
  if (sheetBody) lastSheet.current = sheetBody
  // In Waris, closing the sheet unpicks the deceased, except on phones: there it only hides the drawer
  // (it covers most of the tree), and the chip's x unpicks.
  const closeSheet = () => (!warisOn ? setEditing(false) : innerWidth <= 640 ? setWarisHidden(true) : unpick())

  const hint =
    // Build, a card selected, but zoomed out too far for its buttons: say how to get them back.
    mode === 'build' && selected && doc.people[selected] && zoomedFar ? t('app.zoomInHint')
    // A brand-new tree (just you): where to go next.
    : mode === 'build' && people.length === 1 && !editing ? t('app.firstHint')
    // Mahram and waris need relatives to say anything.
    : mode !== 'build' && people.length < 2 ? t('app.needPeopleHint')
    : mode === 'mahram' && !mahramOn ? t('app.mahramHint') : mode === 'waris' && !warisOn && !hintAfterSheet ? t('app.warisHint') : null

  return (
    <div className={`app ${fresh ? 'fresh' : ''}`}>
      <header className="toolbar">
        {/* Back to the landing page, in the editor's language path (/app/ → /, /en/app/ → /en/) */}
        <a className="brand" href={location.pathname.startsWith('/en/') ? '/en/' : '/'}>
          <Logo size={28} />
          <span>{t('app.title')}</span>
        </a>
        <Segmented
          className="modes"
          label={t('app.modes')}
          value={mode}
          onChange={switchMode}
          options={MODES.map(({ mode: m, icon: Icon }, i) => ({ value: m, label: t(`app.mode_${m}`), icon: <Icon size={16} />, tip: withKeys(t(`app.mode_${m}`), `${i + 1}`) }))}
        />
        {/* Build: whose view the labels use (x resets it). Mahram and waris: the picked person, always
            with an x that unpicks; no chip until someone is picked. */}
        {fresh ? null : mode === 'build' ? (
          <Tip label={t('app.viewingAsHint')}>
            <span className="chip">
              <Eye size={15} />
              <b>{nameOf(perspective!)}</b>
              {perspective !== doc.rootId && (
                <Button variant="icon" aria-label={t('app.resetView')} onClick={() => setSavedPerspective(null)}>
                  <X size={14} />
                </Button>
              )}
            </span>
          </Tip>
        ) : (
          picked && (
            <Tip label={t(warisOn ? 'app.warisForHint' : 'app.mahramForHint')}>
              <span className="chip">
                {warisOn ? <Scale size={15} /> : <HeartHandshake size={15} />}
                <b>{nameOf(picked)}</b>
                <Button variant="icon" aria-label={t('close')} onClick={unpick}>
                  <X size={14} />
                </Button>
              </span>
            </Tip>
          )
        )}
        <SearchBox
          className="search"
          icon={<Search size={16} />}
          items={people}
          toText={(id) => `${nameOf(id)} ${labels[id] ?? ''}`}
          render={(id) => (
            <>
              <Avatar person={doc.people[id]} />
              <span className="ui-item-text">
                {nameOf(id)}
                <small>{labels[id]}</small>
              </span>
            </>
          )}
          // In mahram and waris, picking from search picks that person, like clicking their card.
          onPick={(id) => {
            focusOn(id)
            if (mode !== 'build') onSelect(id)
          }}
          placeholder={t('app.search')}
          shortcut="/"
          empty={t('app.noMatches')}
        />
        <div className="tools">
          <IconButton label={withKeys(t('app.undo'), 'Ctrl+Z')} disabled={!h.past.length} onClick={() => dispatch({ type: 'undo' })}>
            <Undo2 size={18} />
          </IconButton>
          <IconButton label={withKeys(t('app.redo'), 'Ctrl+Shift+Z')} disabled={!h.future.length} onClick={() => dispatch({ type: 'redo' })}>
            <Redo2 size={18} />
          </IconButton>
          <Menu trigger={<MoreHorizontal size={18} />} label={t('app.more')} offset={18}>
            <MenuItem icon={<FilePlus size={16} />} disabled={fresh} onClick={() => setPendingImport({ doc: null, title: t('app.newConfirm'), confirm: t('app.newTree') })}>
              {t('app.newTree')}
            </MenuItem>
            <MenuItem icon={<Upload size={16} />} onClick={() => importRef.current?.click()}>
              {t('app.import')}
            </MenuItem>
            <MenuItem icon={<Download size={16} />} disabled={fresh} onClick={exportJson}>
              {t('app.export')}
            </MenuItem>
            <MenuItem
              icon={<Image size={16} />}
              disabled={fresh}
              onClick={() => {
                setSelected(null) // no selection ring in the picture; it fades while the dialog opens
                setSaveOptions({ ...saveOptions, cards }) // start from the cards on screen
                setSaving(true)
              }}
            >
              {t('app.saveAs')}
            </MenuItem>
            <MenuSeparator />
            <Submenu icon={<BookOpen size={16} />} label={t('app.loadSample')}>
              {SAMPLES.map((s) => (
                <MenuItem
                  key={s.key}
                  onClick={() => openSample(s)}
                >
                  {sampleName(t, s)}
                </MenuItem>
              ))}
            </Submenu>
            <MenuSeparator />
            <MenuGroup
              label={
                <>
                  <Palette size={14} /> {t('app.cards')}
                </>
              }
            >
              {(['color', 'plain'] as const).map((c) => (
                <MenuItem key={c} icon={cards === c ? <Check size={16} /> : <span className="icon-gap" />} onClick={() => setCards(c)}>
                  {t(c === 'color' ? 'app.cardsColor' : 'app.cardsPlain')}
                </MenuItem>
              ))}
            </MenuGroup>
            <MenuSeparator />
            <MenuGroup
              label={
                <>
                  <Languages size={14} /> {t('app.language')}
                </>
              }
            >
              {Object.entries(LANGUAGES).map(([code, name]) => (
                <MenuItem key={code} icon={i18n.language === code ? <Check size={16} /> : <span className="icon-gap" />} onClick={() => setLanguage(code as Language)}>
                  {name}
                </MenuItem>
              ))}
            </MenuGroup>
          </Menu>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) importJson(f)
            }}
          />
        </div>
      </header>
      <main>
        <EditorContext.Provider value={editor}>
          <Canvas
            doc={doc}
            viewpoint={viewpoint}
            badges={badges}
            labels={labels}
            selected={selected}
            onSelect={onSelect}
            building={mode === 'build'}
            onOpen={(id) => mode === 'build' && editor.edit(id)}
            // Nobody picked (mahram, waris): just go to the build viewpoint, without selecting anyone.
            onCenter={() => (viewpoint ? focusOn(viewpoint) : flow.fitView({ nodes: [{ id: perspective! }], maxZoom: 1.2, duration: 400 }))}
            collapsed={collapsed}
            onToggle={(id) =>
              setCollapsed((s) => {
                const n = new Set(s)
                n.has(id) ? n.delete(id) : n.add(id)
                return n
              })
            }
          />
        </EditorContext.Provider>
        <Hint text={hint} />
        <Sheet open={!!sheetBody && !(warisOn && warisHidden)} onClose={closeSheet}>
          {sheetBody ?? lastSheet.current}
        </Sheet>
        <SaveDialog
          open={saving}
          onClose={() => setSaving(false)}
          options={saveOptions}
          onOptions={setSaveOptions}
          hasBadges={Object.keys(badges).length > 0}
          fileName={fileName}
          onError={() => setToast(t('app.exportImageFailed'))}
        />
        <Confirm
          open={!!pendingImport}
          title={pendingImport?.title ?? ''}
          confirmLabel={pendingImport?.confirm ?? ''}
          cancelLabel={t('cancel')}
          onConfirm={() => {
            const next = pendingImport!.doc
            dispatch(next ? { type: 'commit', doc: next } : { type: 'new' })
            setSelected(null)
            centreOn(next ? next.rootId : draft.rootId)
          }}
          onClose={() => setPendingImport(null)}
        />
      </main>
    </div>
  )
}

/**
 * The first screen, on the board: your own card is the form. Fill in your name and gender on it, and
 * it becomes the first card of the tree, in the same place.
 */
interface StartProps {
  onCreate: (name: string, g: Gender) => void
  onSample: (s: Sample) => void
  onOpen: () => void
}
/**
 * No tree yet: your own card is the form, over the board where it will sit. Fill in your name and gender,
 * and it becomes the first card of the tree, in the same place.
 */
function Start({ onCreate, onSample, onOpen }: StartProps) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [gender, setGender] = useState<Gender>('male')
  const letter = name.match(/\p{L}/u)?.[0]?.toUpperCase()
  return (
    <form
      className="start"
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) onCreate(name.trim(), gender)
      }}
    >
      <h1>{t('start.lead')}</h1>
      <div className={`card start-card ${gender}`}>
        <span className={`avatar ${gender}`}>{letter ?? <User size={20} />}</span>
        <div className="start-fields">
          <input className="start-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('start.yourName')} aria-label={t('start.yourName')} autoComplete="off" autoFocus />
          <div className="start-gender" role="group" aria-label={t('start.gender')}>
            {(['male', 'female'] as const).map((g) => (
              <button type="button" key={g} aria-pressed={gender === g} onClick={() => setGender(g)}>
                {g === 'male' ? <Mars size={14} /> : <Venus size={14} />}
                {t(`start.${g}`)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="start-actions">
        <Button type="submit" variant="primary" disabled={!name.trim()}>
          {t('start.create')}
          <ArrowRight size={18} />
        </Button>
        <div className="start-alts">
          <Menu trigger={t('start.sample')} label={t('start.sample')} className="start-link" align="center" tip={false}>
            {SAMPLES.map((s) => (
              <MenuItem key={s.key} onClick={() => onSample(s)}>
                {sampleName(t, s)}
              </MenuItem>
            ))}
          </Menu>
          <span aria-hidden="true">·</span>
          <button type="button" className="start-link" onClick={onOpen}>
            {t('start.open')}
          </button>
        </div>
      </div>
    </form>
  )
}
