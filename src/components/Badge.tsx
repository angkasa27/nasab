import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { HoverCard, useSwap } from './ui'

export interface BadgeInfo {
  text: string
  /** Shown on hover, or on tap on touch screens. */
  tip: string
  tone: 'good' | 'warn' | 'muted' | 'accent'
  /** Shown instead of the text; the text stays as the accessible label. */
  icon?: ReactNode
  /** Its mode was just switched off: still shown for a moment while it fades out. */
  leaving?: boolean
}

/**
 * Small label on a card; hover or tap shows why. When it changes (another viewpoint, another
 * answer), the old words fade out on top while the new ones fade in, the badge resizes and its
 * colour fades: the same as the hint (styles.css).
 */
export function Badge({ info }: { info: BadgeInfo }) {
  const { shown, old } = useSwap(info, `${info.text}|${info.tone}`)
  const body = useRef<HTMLSpanElement>(null)
  const measure = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    if (body.current && measure.current) body.current.style.width = `${measure.current.offsetWidth + 1}px` // layout size (not zoomed or scaled); +1 for the rounding
  }, [shown.text, shown.icon])
  const content = (b: BadgeInfo) => b.icon ?? b.text
  return (
    <HoverCard className={`badge ${info.tone}${info.icon ? ' icon' : ''}${info.leaving ? ' leaving' : ''}`} label={`${info.text}: ${info.tip}`}
      trigger={
        <span ref={body} className="badge-body">
          {old && old.text !== shown.text && (
            <span key={old.text} className="badge-text old" aria-hidden>
              {content(old)}
            </span>
          )}
          <span key={shown.text} className="badge-text">
            {content(shown)}
          </span>
          <span ref={measure} className="badge-measure" aria-hidden>
            {content(shown)}
          </span>
        </span>
      }
    >
      {info.tip}
    </HoverCard>
  )
}
