import { useState } from 'react'

export interface BadgeInfo {
  text: string
  /** Shown on hover, or on tap on touch screens. */
  tip: string
  tone: 'good' | 'warn' | 'muted' | 'accent'
}

/** Small label on a card with a tooltip. Tapping toggles the tooltip, so it works without hover. */
export function Badge({ info }: { info: BadgeInfo }) {
  const [open, setOpen] = useState(false)
  return (
    <span
      className={`badge ${info.tone} ${open ? 'open' : ''}`}
      tabIndex={0}
      aria-label={`${info.text}: ${info.tip}`}
      onClick={(e) => {
        e.stopPropagation() // don't select the card
        setOpen((o) => !o)
      }}
      onBlur={() => setOpen(false)}
    >
      {info.text}
      <span role="tooltip" className="tip">
        {info.tip}
      </span>
    </span>
  )
}
