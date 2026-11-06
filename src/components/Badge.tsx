import { HoverCard } from './ui'

export interface BadgeInfo {
  text: string
  /** Shown on hover, or on tap on touch screens. */
  tip: string
  tone: 'good' | 'warn' | 'muted' | 'accent'
}

/** Small label on a card; hover or tap shows why. */
export function Badge({ info }: { info: BadgeInfo }) {
  return (
    <HoverCard className={`badge ${info.tone}`} trigger={info.text} label={`${info.text}: ${info.tip}`}>
      {info.tip}
    </HoverCard>
  )
}
