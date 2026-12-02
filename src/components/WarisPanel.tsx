import { useTranslation } from 'react-i18next'
import type { TreeDoc } from '../model/types'
import { show } from '../model/fraction'
import type { Answers, Madhhab, WarisResult } from '../model/faraid'
import { formatNumber, settleEstate, splitAmount } from '../model/format'
import { RotateCcw, Scale, Wallet, X } from 'lucide-react'
import { Button, IconButton, Input, Segmented, Select, SheetTitle } from './ui'

/** The amounts typed in, as digits (per field). */
export type Money = { total: string; funeral: string; debts: string; bequest: string }
export const NO_MONEY: Money = { total: '', funeral: '', debts: '', bequest: '' }

interface Props {
  doc: TreeDoc
  deceasedId: string
  result: WarisResult | null // null: faraid doesn't apply (a prophet)
  answers: Answers
  onAnswer: (id: string, a: Answers[string]) => void
  money: Money
  onMoney: (m: Money) => void
  /** Clears the amounts and answers for this person (kept per person, in App). */
  onReset: () => void
  madhhab: Madhhab
  onMadhhab: (m: Madhhab) => void
  labelOf: (id: string) => string
  onClose: () => void
}

/** Shows a waris result. All the rules live in model/faraid.ts; this only displays them. */
export function WarisPanel({ doc, deceasedId, result, answers, onAnswer, money, onMoney, onReset, madhhab, onMadhhab, labelOf, onClose }: Props) {
  const { t } = useTranslation()
  // Digits only, per field. Costs, debts and the bequest come off the total before the heirs' split.
  const num = (k: keyof typeof money) => Number(money[k]) || 0
  const name = (id: string) => doc.people[id].name ?? t('unknown')
  const deceased = doc.people[deceasedId]
  const amount = num('total')
  const estate = settleEstate(amount, num('funeral'), num('debts'), num('bequest'))
  const deducted = amount > 0 && estate.toHeirs !== amount
  // Baitul mal is split like one more heir, so the remainder is only what rounding left over.
  const split = result && estate.toHeirs ? splitAmount(estate.toHeirs, [...result.heirs.map((h) => h.share), result.baitulMal]) : null
  const entered = Object.values(money).some(Boolean) || Object.keys(answers).length > 0
  const field = (k: keyof typeof money, label: string, placeholder?: string) => (
    <label className="field">
      <span className="field-label">{label}</span>
      <Input
        icon={<Wallet size={16} />}
        inputMode="numeric"
        placeholder={placeholder}
        value={num(k) ? formatNumber(num(k)) : money[k]}
        onChange={(e) => onMoney({ ...money, [k]: e.target.value.replace(/\D/g, '').slice(0, 15) })}
      />
    </label>
  )

  return (
    <div className="panel waris">
      <header className="panel-head">
        <div className="head-icon">
          <Scale size={22} />
        </div>
        <div className="who">
          <SheetTitle>{name(deceasedId)}</SheetTitle>
          <p className="rel">{t(deceased.deceased ? 'waris.headEstate' : 'waris.headIfDiedToday')}</p>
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
            {field('total', t('waris.total'), t('waris.totalPlaceholder'))}
            {amount > 0 && (
              <>
                {field('funeral', t('waris.funeral'))}
                {field('debts', t('waris.debts'))}
                {field('bequest', t('waris.bequest'))}
                <p className="meta">{t('waris.bequestHint')}</p>
              </>
            )}
          </section>

          {deducted && (
            <section>
              <h3>{t('waris.fromEstate')}</h3>
              <dl className="ledger">
                <dt>{t('waris.estate')}</dt>
                <dd>{formatNumber(amount)}</dd>
                {num('funeral') > 0 && (
                  <>
                    <dt>{t('waris.funeral')}</dt>
                    <dd>−{formatNumber(num('funeral'))}</dd>
                  </>
                )}
                {num('debts') > 0 && (
                  <>
                    <dt>{t('waris.debts')}</dt>
                    <dd>−{formatNumber(num('debts'))}</dd>
                  </>
                )}
                {estate.bequest > 0 && (
                  <>
                    <dt>{t('waris.bequest')}</dt>
                    <dd>−{formatNumber(estate.bequest)}</dd>
                  </>
                )}
                <dt className="total-row">{t('waris.toHeirs')}</dt>
                <dd className="total-row">{formatNumber(estate.toHeirs)}</dd>
              </dl>
              {estate.shortfall > 0 ? (
                <p className="warning">{t('waris.shortfall', { amount: formatNumber(estate.shortfall) })}</p>
              ) : (
                estate.capped && num('bequest') > 0 && <p className="warning">{t('waris.bequestCapped', { amount: formatNumber(estate.bequest) })}</p>
              )}
            </section>
          )}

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

      {result && !result.error && (
        <footer className="panel-foot">
          <Button variant="danger" className="reset-waris" disabled={!entered} onClick={onReset}>
            <RotateCcw size={16} />
            {t('waris.reset')}
          </Button>
        </footer>
      )}
    </div>
  )
}
