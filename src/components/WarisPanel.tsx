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
  const name = (id: string) => doc.people[id].name ?? 'Unknown'
  const deceased = doc.people[deceasedId]
  const amount = Number(total.replace(/\D/g, '')) || 0
  const split = result && amount ? splitAmount(amount, result.heirs.map((h) => h.share)) : null

  return (
    <aside className="panel waris">
      <button className="close" onClick={onClose} aria-label="Close">
        ×
      </button>
      <h2>Waris</h2>
      <p className="rel">{deceased.deceased ? `Estate of ${name(deceasedId)}` : `If ${name(deceasedId)} died today`}</p>

      {!result ? (
        <p className="warning">
          Faraid doesn't apply: prophets leave no inheritance ("We prophets are not inherited from; what we leave is
          charity").
        </p>
      ) : result.error ? (
        <p className="warning">Faraid applies to a Muslim's estate; {name(deceasedId)} is marked as not Muslim.</p>
      ) : (
        <>
          <div className="madhhab" role="group" aria-label="Rules">
            {(['syafii', 'khi'] as const).map((m) => (
              <button key={m} className={madhhab === m ? 'on' : ''} aria-pressed={madhhab === m} onClick={() => onMadhhab(m)}>
                {m === 'syafii' ? "Syafi'i" : 'KHI'}
              </button>
            ))}
          </div>

          <label className="total">
            Total estate (optional)
            <input
              inputMode="numeric"
              placeholder="e.g. 1.250.000"
              value={amount ? formatNumber(amount) : total}
              onChange={(e) => setTotal(e.target.value)}
            />
          </label>

          {result.questions.length > 0 && (
            <div className="questions">
              <h3>Who died first?</h3>
              {result.questions.map((id) => (
                <label key={id}>
                  Did {name(id)} die before or after {name(deceasedId)}?
                  <select value={answers[id] ?? ''} onChange={(e) => onAnswer(id, e.target.value as Answers[string])}>
                    <option value="" disabled>
                      Choose…
                    </option>
                    <option value="before">Before</option>
                    <option value="after">After</option>
                    <option value="unknown">Don't know (treat as died together)</option>
                  </select>
                </label>
              ))}
            </div>
          )}

          {result.skipped.length > 0 && (
            <p className="warning">
              Left out {result.skipped.length} Unknown {result.skipped.length === 1 ? 'person' : 'people'} who would inherit if
              alive ({result.skipped.map(labelOf).join(', ')}). Name them, or mark them deceased.
            </p>
          )}

          <h3>Heirs</h3>
          {result.heirs.length === 0 && <p>No heirs.</p>}
          <ul className="heirs">
            {result.heirs.map((h, i) => (
              <li key={h.id}>
                <div className="heir-head">
                  <b>{name(h.id)}</b>
                  <span className="share">{show(h.share)}</span>
                </div>
                <div className="heir-sub">
                  {t(`role_${h.role}`)} · {t(`basis_${h.basis}`)}
                </div>
                {split && <div className="amount">{formatNumber(split.parts[i])}</div>}
              </li>
            ))}
          </ul>
          {split && split.remainder > 0 && <p className="heir-sub">Rounding remainder: {formatNumber(split.remainder)}</p>}
          {result.baitulMal.n > 0 && (
            <p className="heir-sub">
              Baitul mal: {show(result.baitulMal)}
              {amount ? ` (${formatNumber(Math.floor((amount * result.baitulMal.n) / result.baitulMal.d))})` : ''}
            </p>
          )}

          {result.blocked.length > 0 && (
            <>
              <h3>Not inheriting</h3>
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
            <summary>How it was calculated</summary>
            <p>
              Base (asal masalah): {result.steps.base}
              {result.steps.awlTo ? `, raised by 'awl to ${result.steps.awlTo}` : ''}
            </p>
            <ul>
              {result.steps.notes.map((n) => (
                <li key={n}>{t(`note_${n}`)}</li>
              ))}
            </ul>
          </details>
        </>
      )}

      <p className="disclaimer">For guidance. Confirm with a scholar or the Pengadilan Agama.</p>
    </aside>
  )
}
