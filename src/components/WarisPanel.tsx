import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TreeDoc } from '../model/types'
import { show } from '../model/fraction'
import type { Answers, Madhhab, WarisResult } from '../model/faraid'
import { formatNumber, splitAmount } from '../model/format'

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
  const split = result && amount ? splitAmount(amount, result.heirs.map((h) => h.share)) : null

  return (
    <aside className="panel waris">
      <button className="close" onClick={onClose} aria-label={t('close')}>
        ×
      </button>
      <h2>{t('waris.title')}</h2>
      <p className="rel">{t(deceased.deceased ? 'waris.estateOf' : 'waris.ifDiedToday', { name: name(deceasedId) })}</p>

      {!result ? (
        <p className="warning">{t('waris.prophet')}</p>
      ) : result.error ? (
        <p className="warning">{t('waris.notMuslim', { name: name(deceasedId) })}</p>
      ) : (
        <>
          <div className="madhhab" role="group" aria-label={t('waris.rules')}>
            {(['syafii', 'khi'] as const).map((m) => (
              <button key={m} className={madhhab === m ? 'on' : ''} aria-pressed={madhhab === m} onClick={() => onMadhhab(m)}>
                {t(`waris.${m}`)}
              </button>
            ))}
          </div>

          <label className="total">
            {t('waris.total')}
            <input
              inputMode="numeric"
              placeholder={t('waris.totalPlaceholder')}
              value={amount ? formatNumber(amount) : total}
              onChange={(e) => setTotal(e.target.value)}
            />
          </label>

          {result.questions.length > 0 && (
            <div className="questions">
              <h3>{t('waris.whoDiedFirst')}</h3>
              {result.questions.map((id) => (
                <label key={id}>
                  {t('waris.diedBeforeOrAfter', { name: name(id), deceased: name(deceasedId) })}
                  <select value={answers[id] ?? ''} onChange={(e) => onAnswer(id, e.target.value as Answers[string])}>
                    <option value="" disabled>
                      {t('choose')}
                    </option>
                    <option value="before">{t('waris.before')}</option>
                    <option value="after">{t('waris.after')}</option>
                    <option value="unknown">{t('waris.dontKnow')}</option>
                  </select>
                </label>
              ))}
            </div>
          )}

          {result.skipped.length > 0 && (
            <p className="warning">
              {t('waris.skipped', { count: result.skipped.length, list: result.skipped.map(labelOf).join(', ') })}
            </p>
          )}

          <h3>{t('waris.heirs')}</h3>
          {result.heirs.length === 0 && <p>{t('waris.noHeirs')}</p>}
          <ul className="heirs">
            {result.heirs.map((h, i) => (
              <li key={h.id}>
                <div className="heir-head">
                  <b>{name(h.id)}</b>
                  <span className="share">{show(h.share)}</span>
                </div>
                <div className="heir-sub">
                  {t('waris.roleAndBasis', { role: t(`role_${h.role}`), basis: t(`basis_${h.basis}`) })}
                </div>
                {split && <div className="amount">{formatNumber(split.parts[i])}</div>}
              </li>
            ))}
          </ul>
          {split && split.remainder > 0 && <p className="heir-sub">{t('waris.roundingRemainder', { amount: formatNumber(split.remainder) })}</p>}
          {result.baitulMal.n > 0 && (
            <p className="heir-sub">
              {amount
                ? t('waris.baitulMalAmount', {
                    share: show(result.baitulMal),
                    amount: formatNumber(Math.floor((amount * result.baitulMal.n) / result.baitulMal.d)),
                  })
                : t('waris.baitulMal', { share: show(result.baitulMal) })}
            </p>
          )}

          {result.blocked.length > 0 && (
            <>
              <h3>{t('waris.notInheriting')}</h3>
              <ul className="blocked">
                {result.blocked.map((b) => (
                  <li key={b.id + b.reason}>
                    <b>{name(b.id)}</b> <span className="heir-sub">({labelOf(b.id)})</span>
                    <div className="heir-sub">
                      {b.reason === 'blocked'
                        ? b.by
                          ? t('blocked_blocked', { by: name(b.by) })
                          : t('blocked_blocked_nobody')
                        : t(`blocked_${b.reason}`)}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}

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
        </>
      )}

      <p className="disclaimer">{t('waris.disclaimer')}</p>
    </aside>
  )
}
