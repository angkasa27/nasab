import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Gender, PartialDate, Person, TreeDoc } from '../model/types'
import * as ops from '../model/ops'
import { label, type Rel } from '../model/kinship'

interface Props {
  doc: TreeDoc
  id: string
  rels: Rel[]
  apply: (r: ops.Result) => void
  onClose: () => void
  onDeleted: () => void
}

const he = (g: Gender, male: string, female: string) => (g === 'male' ? male : female)

export function Panel({ doc, id, rels, apply, onClose, onDeleted }: Props) {
  const { t } = useTranslation()
  const p = doc.people[id]
  const name = (pid: string) => doc.people[pid].name ?? 'Unknown'
  const unions = ops.unionsOf(doc, id)
  const [linkTo, setLinkTo] = useState('')
  const linkable = Object.values(doc.people).filter(
    (q) => q.gender !== p.gender && !unions.some((u) => u.partners.includes(q.id)),
  )

  return (
    <aside className="panel">
      <button className="close" onClick={onClose} aria-label="Close">
        ×
      </button>
      <h2>{p.name ?? 'Unknown'}</h2>
      {rels[0] && <p className="rel">{label(t, rels[0])}</p>}
      {rels.length > 1 && (
        <p className="also">also: {rels.slice(1).map((r) => label(t, r)).join(', ')}</p>
      )}

      <EditForm person={p} onSave={(patch) => apply(ops.editPerson(doc, id, patch))} />
      <OrderWarning doc={doc} person={p} />

      <h3>Add relative</h3>
      <div className="actions">
        <button onClick={() => apply(ops.addParent(doc, id, 'male'))}>Father</button>
        <button onClick={() => apply(ops.addParent(doc, id, 'female'))}>Mother</button>
        <button onClick={() => apply(ops.addSibling(doc, id, 'male', 'older'))}>Older brother</button>
        <button onClick={() => apply(ops.addSibling(doc, id, 'female', 'older'))}>Older sister</button>
        <button onClick={() => apply(ops.addSibling(doc, id, 'male', 'younger'))}>Younger brother</button>
        <button onClick={() => apply(ops.addSibling(doc, id, 'female', 'younger'))}>Younger sister</button>
        <button onClick={() => apply(ops.addSibling(doc, id, 'male', 'twin'))}>Twin brother</button>
        <button onClick={() => apply(ops.addSibling(doc, id, 'female', 'twin'))}>Twin sister</button>
        <button onClick={() => apply(ops.addSpouse(doc, id))}>{he(p.gender, 'Wife', 'Husband')}</button>
        {unions.length === 0 && (
          <>
            <button onClick={() => apply(ops.addChild(doc, id, 'male'))}>Son</button>
            <button onClick={() => apply(ops.addChild(doc, id, 'female'))}>Daughter</button>
          </>
        )}
      </div>

      {unions.length > 0 && <h3>{he(p.gender, 'Wives', 'Husbands')}</h3>}
      {unions.map((u) => (
        <div className="spouse" key={u.id}>
          <div className="spouse-row">
            <span>{name(ops.partnerOf(u, id))}</span>
            <select
              value={u.status}
              onChange={(e) => apply(ops.editUnion(doc, u.id, { status: e.target.value as 'married' | 'divorced' }))}
            >
              <option value="married">Married</option>
              <option value="divorced">Divorced</option>
            </select>
          </div>
          <label className="check" title={u.children.length ? 'Children imply dukhul' : undefined}>
            <input
              type="checkbox"
              checked={u.consummated || u.children.length > 0}
              disabled={u.children.length > 0}
              onChange={(e) => apply(ops.editUnion(doc, u.id, { consummated: e.target.checked }))}
            />
            Consummated (dukhul)
          </label>
          <div className="actions">
            <button onClick={() => apply(ops.addChild(doc, id, 'male', u.id))}>+ Son</button>
            <button onClick={() => apply(ops.addChild(doc, id, 'female', u.id))}>+ Daughter</button>
          </div>
        </div>
      ))}

      <h3>Link existing person as {he(p.gender, 'wife', 'husband')}</h3>
      <div className="link">
        <select value={linkTo} onChange={(e) => setLinkTo(e.target.value)}>
          <option value="">Choose…</option>
          {linkable.map((q) => (
            <option key={q.id} value={q.id}>
              {q.name ?? 'Unknown'}
            </option>
          ))}
        </select>
        <button disabled={!linkTo} onClick={() => apply(ops.linkSpouse(doc, id, linkTo))}>
          Link
        </button>
      </div>

      <h3>Manage</h3>
      <div className="actions">
        {id !== doc.meId && <button onClick={() => apply(ops.setMe(doc, id))}>Set as me</button>}
        <button onClick={() => apply(ops.clearDetails(doc, id))}>Clear details</button>
        {id !== doc.meId && (
          <button
            className="danger"
            onClick={() => {
              if (!confirm(`Delete ${p.name ?? 'this person'}?`)) return
              const r = ops.deletePerson(doc, id)
              apply(r)
              if ('doc' in r) onDeleted()
            }}
          >
            Delete
          </button>
        )}
      </div>
    </aside>
  )
}

/** Inputs are uncontrolled; this pushes outside changes (undo, redo) into fields that aren't being edited. */
function useSync(ref: React.RefObject<HTMLElement | null>, values: string[]) {
  const key = JSON.stringify(values)
  useEffect(() => {
    const el = ref.current
    if (!el || el.contains(document.activeElement)) return
    const inputs = el instanceof HTMLInputElement ? [el] : Array.from(el.querySelectorAll('input'))
    inputs.forEach((i, n) => (i.value = values[n] ?? ''))
  }, [key])
}

function EditForm({ person, onSave }: { person: Person; onSave: (patch: Partial<Person>) => void }) {
  const nameRef = useRef<HTMLInputElement>(null)
  useSync(nameRef, [person.name ?? ''])
  return (
    <form className="edit" onSubmit={(e) => e.preventDefault()}>
      <label>
        Name
        <input
          ref={nameRef}
          defaultValue={person.name ?? ''}
          placeholder="Unknown"
          onBlur={(e) => {
            const v = e.target.value.trim() || null
            if (v !== person.name) onSave({ name: v })
          }}
        />
      </label>
      <DateField label="Born" value={person.birth} onSave={(birth) => onSave({ birth })} />
      <label className="check">
        <input type="checkbox" checked={person.muslim} onChange={(e) => onSave({ muslim: e.target.checked })} />
        Muslim
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={person.deceased}
          onChange={(e) => onSave(e.target.checked ? { deceased: true } : { deceased: false, death: null })}
        />
        Deceased
      </label>
      {person.deceased && <DateField label="Died (optional)" value={person.death} onSave={(death) => onSave({ death })} />}
    </form>
  )
}

const num = (v: string, min: number, max: number) => {
  const n = Number(v)
  return v && Number.isInteger(n) && n >= min && n <= max ? n : undefined
}

function DateField({ label, value, onSave }: { label: string; value: PartialDate | null; onSave: (d: PartialDate | null) => void }) {
  const ref = useRef<HTMLFieldSetElement>(null)
  useSync(ref, [value?.year, value?.month, value?.day].map((v) => (v ? String(v) : '')))
  const save = (e: React.FocusEvent<HTMLFieldSetElement>) => {
    if (e.currentTarget.contains(e.relatedTarget)) return // still inside this date
    const [y, m, d] = Array.from(e.currentTarget.querySelectorAll('input')).map((i) => i.value)
    const year = num(y, 1, 3000)
    const next = year ? { year, month: num(m, 1, 12), day: num(d, 1, 31) } : null
    if (next && !next.month) delete next.month
    if (next && (!next.month || !next.day)) delete next.day
    if (JSON.stringify(next) !== JSON.stringify(value)) onSave(next)
  }
  return (
    <fieldset className="date" ref={ref} onBlur={save}>
      <legend>{label}</legend>
      <input inputMode="numeric" placeholder="Year" defaultValue={value?.year ?? ''} aria-label={`${label} year`} />
      <input inputMode="numeric" placeholder="Month" defaultValue={value?.month ?? ''} aria-label={`${label} month`} />
      <input inputMode="numeric" placeholder="Day" defaultValue={value?.day ?? ''} aria-label={`${label} day`} />
    </fieldset>
  )
}

/** Birth order is the source of truth; warn when known birth years disagree with it. */
function OrderWarning({ doc, person }: { doc: TreeDoc; person: Person }) {
  const u = ops.parentUnion(doc, person.id)
  if (!u || !person.birth) return null
  const clash = u.children
    .map((c) => doc.people[c])
    .filter((s) => s.id !== person.id && s.birth)
    .find(
      (s) =>
        (s.birthOrder < person.birthOrder && s.birth!.year > person.birth!.year) ||
        (s.birthOrder > person.birthOrder && s.birth!.year < person.birth!.year),
    )
  if (!clash) return null
  return (
    <p className="warning">
      Birth year doesn't match the birth order with {clash.name ?? 'Unknown'}. The order on the chart is what counts.
    </p>
  )
}
