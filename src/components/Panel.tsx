import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarHeart, CalendarX2, Crown, Eraser, Eye, Heart, MoreHorizontal, Trash2, TriangleAlert, User, X } from 'lucide-react'
import type { PartialDate, Person, TreeDoc } from '../model/types'
import * as ops from '../model/ops'
import { label, type Rel } from '../model/kinship'
import { Avatar } from './Canvas'
import { Button, Checkbox, Confirm, IconButton, Input, Menu, MenuItem, MenuSeparator, Select, SheetTitle, Switch } from './ui'

interface Props {
  doc: TreeDoc
  id: string
  rels: Rel[]
  apply: (r: ops.Result) => void
  viewpoint: string
  onViewFrom: (id: string) => void
  onSelect: (id: string) => void
  onClose: () => void
  onDeleted: () => void
}

/** Details of one person. Adding relatives happens on the canvas, with the + buttons around the card. */
export function Panel({ doc, id, rels, apply, viewpoint, onViewFrom, onSelect, onClose, onDeleted }: Props) {
  const { t } = useTranslation()
  const p = doc.people[id]
  const name = (pid: string) => doc.people[pid].name ?? t('unknown')
  const unions = ops.unionsOf(doc, id)
  const [confirmDelete, setConfirmDelete] = useState(false)

  return (
    <div className="panel">
      <header className="panel-head">
        <Avatar person={p} large />
        <div className="who">
          <SheetTitle>{name(id)}</SheetTitle>
          {rels[0] && <p className="rel">{label(t, rels[0])}</p>}
        </div>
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
          {id !== doc.rootId && (
            <>
              <MenuSeparator />
              <MenuItem danger icon={<Trash2 size={16} />} onClick={() => setConfirmDelete(true)}>
                {t('panel.delete')}
              </MenuItem>
            </>
          )}
        </Menu>
        <IconButton label={t('close')} onClick={onClose}>
          <X size={18} />
        </IconButton>
      </header>
      {rels.length > 1 && (
        <p className="also">{t('panel.also', { list: rels.slice(1).map((r) => label(t, r)).join(', ') })}</p>
      )}
      <OrderWarning doc={doc} person={p} />

      <section>
        <h3>{t('panel.details')}</h3>
        <EditForm person={p} onSave={(patch) => apply(ops.editPerson(doc, id, patch))} />
      </section>

      {unions.length > 0 && (
        <section>
          <h3>{t('panel.spouses', { context: p.gender })}</h3>
          {unions.map((u) => {
            const other = ops.partnerOf(u, id)
            return (
              <div className="spouse" key={u.id}>
                <div className="spouse-row">
                  <Heart size={16} className={u.status === 'divorced' ? 'broken' : 'heart'} />
                  <Button variant="ghost" className="link-name" onClick={() => onSelect(other)}>
                    {name(other)}
                  </Button>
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
                </div>
                <Checkbox
                  checked={u.consummated || u.children.length > 0}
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
      <Confirm
        open={confirmDelete}
        danger
        title={t('panel.deleteConfirm', { name: name(id) })}
        description={t('panel.deleteHint')}
        confirmLabel={t('panel.delete')}
        cancelLabel={t('cancel')}
        onConfirm={() => {
          const r = ops.deletePerson(doc, id)
          apply(r)
          if ('doc' in r) onDeleted()
        }}
        onClose={() => setConfirmDelete(false)}
      />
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

function EditForm({ person, onSave }: { person: Person; onSave: (patch: Partial<Person>) => void }) {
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
            autoFocus={!person.name}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            onBlur={(e) => {
              const v = e.target.value.trim() || null
              if (v !== person.name) onSave({ name: v })
            }}
          />
      </label>
      <DateField icon={<CalendarHeart size={16} />} label={t('panel.born')} value={person.birth} onSave={(birth) => onSave({ birth })} />
      <div className="toggles">
        <Switch checked={person.deceased} onChange={(on) => onSave(on ? { deceased: true } : { deceased: false, death: null })}>
          {t('panel.deceased')}
        </Switch>
        <Switch checked={person.muslim} onChange={(muslim) => onSave({ muslim })}>
          {t('panel.muslim')}
        </Switch>
      </div>
      {person.deceased && (
        <DateField icon={<CalendarX2 size={16} />} label={t('panel.died')} value={person.death} onSave={(death) => onSave({ death })} />
      )}
    </form>
  )
}

const num = (v: string, min: number, max: number) => {
  const n = Number(v)
  return v && Number.isInteger(n) && n >= min && n <= max ? n : undefined
}

function DateField({ icon, label, value, onSave }: { icon: React.ReactNode; label: string; value: PartialDate | null; onSave: (d: PartialDate | null) => void }) {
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
      <legend className="field-label">{label}</legend>
      <Input icon={icon} inputMode="numeric" placeholder={t('panel.yearHint')} defaultValue={value?.year ?? ''} aria-label={part('panel.year')} />
      <Input inputMode="numeric" placeholder={t('panel.monthHint')} defaultValue={value?.month ?? ''} aria-label={part('panel.month')} />
      <Input inputMode="numeric" placeholder={t('panel.dayHint')} defaultValue={value?.day ?? ''} aria-label={part('panel.day')} />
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
