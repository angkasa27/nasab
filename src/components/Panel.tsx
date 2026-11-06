import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PartialDate, Person, TreeDoc } from '../model/types'
import * as ops from '../model/ops'
import { label, type Rel } from '../model/kinship'

interface Props {
  doc: TreeDoc
  id: string
  rels: Rel[]
  apply: (r: ops.Result) => void
  viewpoint: string
  onViewFrom: (id: string) => void
  onWaris: (id: string) => void
  onClose: () => void
  onDeleted: () => void
}

export function Panel({ doc, id, rels, apply, viewpoint, onViewFrom, onWaris, onClose, onDeleted }: Props) {
  const { t } = useTranslation()
  const p = doc.people[id]
  const name = (pid: string) => doc.people[pid].name ?? t('unknown')
  const unions = ops.unionsOf(doc, id)
  const [linkTo, setLinkTo] = useState('')
  const linkable = ops.linkCandidates(doc, id)

  return (
    <aside className="panel">
      <button className="close" onClick={onClose} aria-label={t('close')}>
        ×
      </button>
      <h2>{name(id)}</h2>
      {rels[0] && <p className="rel">{label(t, rels[0])}</p>}
      {rels.length > 1 && (
        <p className="also">{t('panel.also', { list: rels.slice(1).map((r) => label(t, r)).join(', ') })}</p>
      )}

      <EditForm person={p} onSave={(patch) => apply(ops.editPerson(doc, id, patch))} />
      <OrderWarning doc={doc} person={p} />

      <h3>{t('panel.addRelative')}</h3>
      <div className="actions">
        <button onClick={() => apply(ops.addParent(doc, id, 'male'))}>{t('panel.father')}</button>
        <button onClick={() => apply(ops.addParent(doc, id, 'female'))}>{t('panel.mother')}</button>
        <button onClick={() => apply(ops.addSibling(doc, id, 'male', 'older'))}>{t('panel.olderBrother')}</button>
        <button onClick={() => apply(ops.addSibling(doc, id, 'female', 'older'))}>{t('panel.olderSister')}</button>
        <button onClick={() => apply(ops.addSibling(doc, id, 'male', 'younger'))}>{t('panel.youngerBrother')}</button>
        <button onClick={() => apply(ops.addSibling(doc, id, 'female', 'younger'))}>{t('panel.youngerSister')}</button>
        <button onClick={() => apply(ops.addSibling(doc, id, 'male', 'twin'))}>{t('panel.twinBrother')}</button>
        <button onClick={() => apply(ops.addSibling(doc, id, 'female', 'twin'))}>{t('panel.twinSister')}</button>
        <button onClick={() => apply(ops.addSpouse(doc, id))}>{t('panel.addSpouse', { context: p.gender })}</button>
        {unions.length === 0 && (
          <>
            <button onClick={() => apply(ops.addChild(doc, id, 'male'))}>{t('panel.son')}</button>
            <button onClick={() => apply(ops.addChild(doc, id, 'female'))}>{t('panel.daughter')}</button>
          </>
        )}
      </div>

      {unions.length > 0 && <h3>{t('panel.spouses', { context: p.gender })}</h3>}
      {unions.map((u) => (
        <div className="spouse" key={u.id}>
          <div className="spouse-row">
            <span>{name(ops.partnerOf(u, id))}</span>
            <select
              value={u.status}
              onChange={(e) => apply(ops.editUnion(doc, u.id, { status: e.target.value as 'married' | 'divorced' }))}
            >
              <option value="married">{t('panel.married')}</option>
              <option value="divorced">{t('panel.divorced')}</option>
            </select>
          </div>
          <label className="check" title={u.children.length ? t('panel.childrenImplyDukhul') : undefined}>
            <input
              type="checkbox"
              checked={u.consummated || u.children.length > 0}
              disabled={u.children.length > 0}
              onChange={(e) => apply(ops.editUnion(doc, u.id, { consummated: e.target.checked }))}
            />
            {t('panel.consummated')}
          </label>
          <div className="actions">
            <button onClick={() => apply(ops.addChild(doc, id, 'male', u.id))}>{t('panel.addSon')}</button>
            <button onClick={() => apply(ops.addChild(doc, id, 'female', u.id))}>{t('panel.addDaughter')}</button>
          </div>
        </div>
      ))}

      <h3>{t('panel.linkSpouse', { context: p.gender })}</h3>
      <div className="link">
        <select value={linkTo} onChange={(e) => setLinkTo(e.target.value)}>
          <option value="">{t('choose')}</option>
          {linkable.map((q) => (
            <option key={q.id} value={q.id}>
              {name(q.id)}
            </option>
          ))}
        </select>
        <button disabled={!linkTo} onClick={() => apply(ops.linkSpouse(doc, id, linkTo))}>
          {t('panel.link')}
        </button>
      </div>

      <h3>{t('panel.manage')}</h3>
      <div className="actions">
        <button className="wide" onClick={() => onWaris(id)}>
          {p.deceased ? t('panel.calculateWaris') : t('panel.warisIfDiedToday', { name: name(id) })}
        </button>
        {id !== viewpoint && <button onClick={() => onViewFrom(id)}>{t('panel.viewFromHere')}</button>}
        {id !== doc.rootId && <button onClick={() => apply(ops.setRoot(doc, id))}>{t('panel.setRoot')}</button>}
        <button onClick={() => apply(ops.clearDetails(doc, id))}>{t('panel.clearDetails')}</button>
        {id !== doc.rootId && (
          <button
            className="danger"
            onClick={() => {
              if (!confirm(t('panel.deleteConfirm', { name: name(id) }))) return
              const r = ops.deletePerson(doc, id)
              apply(r)
              if ('doc' in r) onDeleted()
            }}
          >
            {t('panel.delete')}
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
  const { t } = useTranslation()
  const nameRef = useRef<HTMLInputElement>(null)
  useSync(nameRef, [person.name ?? ''])
  return (
    <form className="edit" onSubmit={(e) => e.preventDefault()}>
      <label>
        {t('panel.name')}
        <input
          ref={nameRef}
          defaultValue={person.name ?? ''}
          placeholder={t('unknown')}
          onBlur={(e) => {
            const v = e.target.value.trim() || null
            if (v !== person.name) onSave({ name: v })
          }}
        />
      </label>
      <DateField label={t('panel.born')} value={person.birth} onSave={(birth) => onSave({ birth })} />
      <label className="check">
        <input type="checkbox" checked={person.muslim} onChange={(e) => onSave({ muslim: e.target.checked })} />
        {t('panel.muslim')}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={person.deceased}
          onChange={(e) => onSave(e.target.checked ? { deceased: true } : { deceased: false, death: null })}
        />
        {t('panel.deceased')}
      </label>
      {person.deceased && <DateField label={t('panel.died')} value={person.death} onSave={(death) => onSave({ death })} />}
    </form>
  )
}

const num = (v: string, min: number, max: number) => {
  const n = Number(v)
  return v && Number.isInteger(n) && n >= min && n <= max ? n : undefined
}

function DateField({ label, value, onSave }: { label: string; value: PartialDate | null; onSave: (d: PartialDate | null) => void }) {
  const { t } = useTranslation()
  const part = (key: string) => t('panel.dateFieldPart', { field: label, part: t(key).toLowerCase() })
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
      <input inputMode="numeric" placeholder={t('panel.yearHint')} defaultValue={value?.year ?? ''} aria-label={part('panel.year')} />
      <input inputMode="numeric" placeholder={t('panel.monthHint')} defaultValue={value?.month ?? ''} aria-label={part('panel.month')} />
      <input inputMode="numeric" placeholder={t('panel.dayHint')} defaultValue={value?.day ?? ''} aria-label={part('panel.day')} />
    </fieldset>
  )
}

/** Birth order is the source of truth; warn when known birth years disagree with it. */
function OrderWarning({ doc, person }: { doc: TreeDoc; person: Person }) {
  const { t } = useTranslation()
  const clash = ops.birthOrderClash(doc, person.id)
  if (!clash) return null
  return (
    <p className="warning">{t('panel.orderWarning', { name: clash.name ?? t('unknown') })}</p>
  )
}
