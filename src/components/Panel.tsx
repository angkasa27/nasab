import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarHeart, CalendarX2, ChevronRight, Crown, Eraser, Eye, Mars, MoreHorizontal, Trash2, TriangleAlert, User, Venus, X } from 'lucide-react'
import type { PartialDate, Person, TreeDoc } from '../model/types'
import * as ops from '../model/ops'
import { label, type Rel } from '../model/kinship'
import { checkLifeOrder, parseDate, type DateError } from '../model/dates'
import { Avatar } from './Canvas'
import { Button, Checkbox, IconButton, Input, Menu, MenuItem, Segmented, Select, SheetTitle, Switch } from './ui'

interface Props {
  doc: TreeDoc
  id: string
  rels: Rel[]
  apply: (r: ops.Result) => void
  viewpoint: string
  onViewFrom: (id: string) => void
  onSelect: (id: string) => void
  onClose: () => void
  /** Deletes the person (with an undo toast); App owns it so the Delete key can do the same. */
  onDelete: (id: string) => void
}

/** Details of one person. Adding relatives happens on the canvas, with the + buttons around the card. */
export function Panel({ doc, id, rels, apply, viewpoint, onViewFrom, onSelect, onClose, onDelete }: Props) {
  const { t } = useTranslation()
  const p = doc.people[id]
  const name = (pid: string) => doc.people[pid].name ?? t('unknown')
  const unions = ops.unionsOf(doc, id)
  // One line under the name (truncated; the full text is in its tooltip), so the header keeps its height.
  const subtitle = rels[0] && [label(t, rels[0]), rels.length > 1 && t('panel.also', { list: rels.slice(1).map((r) => label(t, r)).join(', ') })].filter(Boolean).join(' · ')

  return (
    <div className="panel">
      <header className="panel-head">
        <Avatar person={p} large />
        <div className="who">
          <SheetTitle>{name(id)}</SheetTitle>
          {rels[0] && <p className="rel" title={subtitle}>{subtitle}</p>}
        </div>
        <div className="tools">
        <Menu trigger={<MoreHorizontal size={18} />} label={t('panel.moreActions')}>
          {id !== viewpoint && (
            <MenuItem icon={<Eye size={16} />} onClick={() => onViewFrom(id)}>
              {t('panel.viewFromHere')}
            </MenuItem>
          )}
          {id !== doc.rootId && (
            <MenuItem icon={<Crown size={16} />} onClick={() => apply(ops.setRoot(doc, id))}>
              {t('panel.setRoot')}
            </MenuItem>
          )}
          <MenuItem icon={<Eraser size={16} />} onClick={() => apply(ops.clearDetails(doc, id))}>
            {t('panel.clearDetails')}
          </MenuItem>
        </Menu>
        <IconButton label={t('close')} onClick={onClose}>
          <X size={18} />
        </IconButton>
        </div>
      </header>
      <OrderWarning doc={doc} person={p} />

      <section>
        <h3>{t('panel.details')}</h3>
        <EditForm person={p} onSave={(patch) => apply(ops.editPerson(doc, id, patch))}>
          <div className="field">
            <span className="field-label">{t('panel.gender')}</span>
            <Segmented
              className="gender"
              label={t('panel.gender')}
              value={p.gender}
              onChange={(g) => apply(ops.setGender(doc, id, g))}
              disabled={unions.length > 0}
              options={(['male', 'female'] as const).map((g) => ({ value: g, className: g, label: t(`start.${g}`), icon: g === 'male' ? <Mars size={16} /> : <Venus size={16} /> }))}
            />
            {unions.length > 0 && <small className="field-hint">{t('panel.genderLocked')}</small>}
          </div>
        </EditForm>
      </section>

      {unions.length > 0 && (
        <section>
          <h3>{t('panel.spouses', { context: p.gender })}</h3>
          {unions.map((u) => {
            const other = ops.partnerOf(u, id)
            return (
              <div className={`spouse ${u.status === 'divorced' ? 'divorced' : ''}`} key={u.id}>
                <button type="button" className="spouse-person" onClick={() => onSelect(other)}>
                  <Avatar person={doc.people[other]} />
                  <span className="spouse-name">{name(other)}</span>
                  <ChevronRight size={14} className="spouse-go" aria-hidden />
                </button>
                <Select<'married' | 'divorced'>
                  className="small"
                  label={t('panel.status')}
                  value={u.status}
                  onChange={(status) => apply(ops.editUnion(doc, u.id, { status }))}
                  items={[
                    { value: 'married', label: t('panel.married') },
                    { value: 'divorced', label: t('panel.divorced') },
                  ]}
                />
                <Checkbox
                  checked={ops.isConsummated(u)}
                  disabled={u.children.length > 0}
                  hint={u.children.length > 0 ? t('panel.childrenImplyDukhul') : undefined}
                  onChange={(consummated) => apply(ops.editUnion(doc, u.id, { consummated }))}
                >
                  {t('panel.consummated')}
                </Checkbox>
              </div>
            )
          })}
        </section>
      )}
      {id !== doc.rootId && (
        <footer className="panel-foot">
          <Button variant="danger" className="delete-person" onClick={() => onDelete(id)}>
            <Trash2 size={16} />
            {t('panel.delete')}
          </Button>
        </footer>
      )}
    </div>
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

function EditForm({ person, onSave, children }: { person: Person; onSave: (patch: Partial<Person>) => void; children?: React.ReactNode }) {
  const { t } = useTranslation()
  const nameRef = useRef<HTMLInputElement>(null)
  useSync(nameRef, [person.name ?? ''])
  return (
    <form className="edit" onSubmit={(e) => e.preventDefault()}>
      <label className="field">
        <span className="field-label">{t('panel.name')}</span>
        <Input
            icon={<User size={16} />}
            ref={nameRef}
            defaultValue={person.name ?? ''}
            placeholder={t('unknown')}
            autoFocus={!person.name && !matchMedia('(pointer: coarse)').matches} // not on touch: the keyboard would cover the sheet
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            onBlur={(e) => {
              const v = e.target.value.trim() || null
              if (v !== person.name) onSave({ name: v })
            }}
          />
      </label>
      {children}
      <DateField
        icon={<CalendarHeart size={16} />}
        label={t('panel.born')}
        value={person.birth}
        check={(birth) => checkLifeOrder('birth', birth, person.death)}
        onSave={(birth) => onSave({ birth })}
      />
      <div className="toggles">
        <Switch checked={person.deceased} onChange={(on) => onSave(on ? { deceased: true } : { deceased: false, death: null })}>
          {t('panel.deceased')}
        </Switch>
        <Switch checked={person.muslim} onChange={(muslim) => onSave({ muslim })}>
          {t('panel.muslim')}
        </Switch>
      </div>
      {person.deceased && (
        <DateField
          icon={<CalendarX2 size={16} />}
          label={t('panel.died')}
          value={person.death}
          check={(death) => checkLifeOrder('death', death, person.birth)}
          onSave={(death) => onSave({ death })}
        />
      )}
    </form>
  )
}

/** Keeps only digits as you type, so negatives and letters can't be entered. */
const digitsOnly = (e: React.FormEvent<HTMLInputElement>) => {
  const el = e.currentTarget
  const clean = el.value.replace(/\D/g, '')
  if (clean !== el.value) el.value = clean
}

function DateField({ icon, label, value, check, onSave }: {
  icon: React.ReactNode
  label: string
  value: PartialDate | null
  /** Extra rule against the person's other date (death not before birth). */
  check: (d: PartialDate | null) => DateError | null
  onSave: (d: PartialDate | null) => void
}) {
  const { t } = useTranslation()
  const part = (key: string) => t('panel.dateFieldPart', { field: label, part: t(key).toLowerCase() })
  const ref = useRef<HTMLFieldSetElement>(null)
  const errorId = useId()
  const [error, setError] = useState<DateError | null>(null)
  useEffect(() => setError(null), [value?.year, value?.month, value?.day]) // undo/redo replaced the date
  useSync(ref, [value?.year, value?.month, value?.day].map((v) => (v ? String(v) : '')))
  const save = (e: React.FocusEvent<HTMLFieldSetElement>) => {
    if (e.currentTarget.contains(e.relatedTarget)) return // still inside this date
    const [y, m, d] = Array.from(e.currentTarget.querySelectorAll('input')).map((i) => i.value)
    const parsed = parseDate(y, m, d)
    const problem = 'error' in parsed ? parsed : check(parsed.date)
    setError(problem)
    if (problem || !('date' in parsed)) return // keep what was typed so it can be fixed; save nothing
    if (JSON.stringify(parsed.date) !== JSON.stringify(value)) onSave(parsed.date)
  }
  const input = { inputMode: 'numeric' as const, onInput: digitsOnly, 'aria-invalid': !!error, 'aria-describedby': error ? errorId : undefined }
  return (
    <fieldset className={`date ${error ? 'invalid' : ''}`} ref={ref} onBlur={save}>
      <legend className="field-label">{label}</legend>
      <Input icon={icon} {...input} maxLength={4} placeholder={t('panel.yearHint')} defaultValue={value?.year ?? ''} aria-label={part('panel.year')} />
      <Input {...input} maxLength={2} placeholder={t('panel.monthHint')} defaultValue={value?.month ?? ''} aria-label={part('panel.month')} />
      <Input {...input} maxLength={2} placeholder={t('panel.dayHint')} defaultValue={value?.day ?? ''} aria-label={part('panel.day')} />
      {error && (
        <p className="field-error" id={errorId} role="alert">
          {t(error.error, error.params)}
        </p>
      )}
    </fieldset>
  )
}

/** Birth order is the source of truth; warn when known birth years disagree with it. */
function OrderWarning({ doc, person }: { doc: TreeDoc; person: Person }) {
  const { t } = useTranslation()
  const clash = ops.birthOrderClash(doc, person.id)
  if (!clash) return null
  return (
    <p className="warning">
      <TriangleAlert size={16} />
      {t('panel.orderWarning', { name: clash.name ?? t('unknown') })}
    </p>
  )
}
