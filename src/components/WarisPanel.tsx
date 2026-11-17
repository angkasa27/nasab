import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TreeDoc } from '../model/types'
import { show } from '../model/fraction'
import type { Answers, Madhhab, WarisResult } from '../model/faraid'
import { formatNumber, splitAmount } from '../model/format'
import { Scale, Wallet, X } from 'lucide-react'
import { IconButton, Input, Segmented, Select, SheetTitle } from './ui'

interface Props {
  doc: TreeDoc
  deceasedId: string
  result: WarisResult | null // null: faraid doesn't apply (a prophet)
  answers: Answers
  onAnswer: (id: string, a: Answers[string]) => void
  madhhab: Madhhab
  onMadhhab: (m: Madhhab) => void
  labelOf: (id: string) => string
  onClose: () => void
}

/** Shows a waris result. All the rules live in model/faraid.ts; this only displays them. */
export function WarisPanel({ doc, deceasedId, result, answers, onAnswer, madhhab, onMadhhab, labelOf, onClose }: Props) {
  const { t } = useTranslation()
  const [total, setTotal] = useState('')
  const name = (id: string) => doc.people[id].name ?? t('unknown')
  const deceased = doc.people[deceasedId]
  const amount = Number(total.replace(/\D/g, '')) || 0
  // Baitul mal is split like one more heir, so the remainder is only what rounding left over.
  const split = result && amount ? splitAmount(amount, [...result.heirs.map((h) => h.share), result.baitulMal]) : null

  return (
    <div className="panel waris">
      <header className="panel-head">
        <div className="head-icon">
          <Scale size={22} />
        </div>
        <div className="who">
          <SheetTitle>{t('waris.title')}</SheetTitle>
          <p className="rel">{t(deceased.deceased ? 'waris.estateOf' : 'waris.ifDiedToday', { name: name(deceasedId) })}</p>
        </div>
        <IconButton label={t('close')} onClick={onClose}>
          <X size={18} />
        </IconButton>
      </header>

      {result?.skipped.length ? (
        <p className="warning">
          {t('waris.skipped', { count: result.skipped.length, list: result.skipped.map(labelOf).join(', ') })}
        </p>
      ) : null}

      {!result ? (
        <p className="warning">{t('waris.prophet')}</p>
      ) : result.error ? (
        <p className="warning">{t('waris.notMuslim', { name: name(deceasedId) })}</p>
      ) : (
        <>
          <section>
            <Segmented
              label={t('waris.rules')}
              value={madhhab}
              onChange={onMadhhab}
              options={(['syafii', 'khi'] as const).map((m) => ({ value: m, label: t(`waris.${m}`) }))}
            />
            <label className="field">
              <span className="field-label">{t('waris.total')}</span>
              <Input
                icon={<Wallet size={16} />}
                inputMode="numeric"
                placeholder={t('waris.totalPlaceholder')}
                value={amount ? formatNumber(amount) : total}
                onChange={(e) => setTotal(e.target.value.replace(/\D/g, '').slice(0, 15))}
              />
            </label>
          </section>

          {result.questions.length > 0 && (
            <section>
              <h3>{t('waris.whoDiedFirst')}</h3>
              {result.questions.map((id) => (
                <label key={id} className="field">
                  <span className="field-label">{t('waris.diedBeforeOrAfter', { name: name(id), deceased: name(deceasedId) })}</span>
                  <Select<Exclude<Answers[string], undefined>>
                    label={t('waris.diedBeforeOrAfter', { name: name(id), deceased: name(deceasedId) })}
                    placeholder={t('choose')}
                    value={answers[id] ?? null}
                    onChange={(v) => onAnswer(id, v)}
                    items={[
                      { value: 'before', label: t('waris.before') },
                      { value: 'after', label: t('waris.after') },
                      { value: 'unknown', label: t('waris.dontKnow') },
                    ]}
                  />
                </label>
              ))}
            </section>
          )}

          <section>
            <h3>{t('waris.heirs')}</h3>
            {result.heirs.length === 0 && <p className="meta">{t('waris.noHeirs')}</p>}
            {result.heirs.length > 0 && (
              <ul className="rows">
                {result.heirs.map((h, i) => (
                  <li key={h.id}>
                    <div className="row-head">
                      <b>{name(h.id)}</b>
                      <span className="share">{show(h.share)}</span>
                    </div>
                    <div className="meta">
                      {t('waris.roleAndBasis', { role: t(`role_${h.role}`), basis: t(`basis_${h.basis}`) })}
                    </div>
                    {split && <div className="amount">{formatNumber(split.parts[i])}</div>}
                  </li>
                ))}
              </ul>
            )}
            {split && split.remainder > 0 && <p className="meta">{t('waris.roundingRemainder', { amount: formatNumber(split.remainder) })}</p>}
            {result.baitulMal.n > 0 && (
              <p className="meta">
                {split
                  ? t('waris.baitulMalAmount', {
                      share: show(result.baitulMal),
                      amount: formatNumber(split.parts[result.heirs.length]),
                    })
                  : t('waris.baitulMal', { share: show(result.baitulMal) })}
              </p>
            )}
          </section>

          {result.blocked.length > 0 && (
            <section>
              <h3>{t('waris.notInheriting')}</h3>
              <ul className="rows quiet">
                {result.blocked.map((b) => (
                  <li key={b.id + b.reason}>
                    <div className="row-head">
                      <b>{name(b.id)}</b>
                      <span className="meta">{labelOf(b.id)}</span>
                    </div>
                    <div className="meta">
                      {b.reason === 'blocked'
                        ? b.by
                          ? t('blocked_blocked', { by: name(b.by) })
                          : t('blocked_blocked_nobody')
                        : t(`blocked_${b.reason}`)}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <details className="steps">
              <summary>{t('waris.howCalculated')}</summary>
              <p>
                {result.steps.awlTo
                  ? t('waris.baseAwl', { base: result.steps.base, awl: result.steps.awlTo })
                  : t('waris.base', { base: result.steps.base })}
              </p>
              <ul>
                {result.steps.notes.map((n) => (
                  <li key={n}>{t(`note_${n}`)}</li>
                ))}
              </ul>
            </details>
          </section>
        </>
      )}

      <section>
        <p className="meta">{t('waris.disclaimer')}</p>
      </section>
    </div>
  )
}
