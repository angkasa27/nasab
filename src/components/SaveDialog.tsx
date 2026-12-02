import { useMemo, useRef, useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { useReactFlow } from '@xyflow/react'
import { useTranslation } from 'react-i18next'
import { toJpeg, toPng, toSvg } from 'html-to-image'
import { TriangleAlert, X } from 'lucide-react'
import { Button, Checkbox, IconButton, Segmented } from './ui'

type Format = 'png' | 'jpg' | 'pdf' | 'svg'
type Part = 'rel' | 'birth' | 'death' | 'badges'
export type SaveOptions = { area: 'all' | 'screen'; format: Format; scale: number; transparent: boolean; cards: 'color' | 'plain'; hide: Part[] }
export const SAVE_DEFAULTS: SaveOptions = { area: 'all', format: 'png', scale: 2, transparent: false, cards: 'color', hide: [] }

const PAD = 48 // around the whole tree
const MAX_SCALE = 4

/** Every browser draws a canvas this big (Safari's limit); bigger ones depend on the browser. */
const SAFE_AREA = 16_777_216
const SAFE_SIDE = 16_384
const fitsCache = new Map<string, boolean>()
/** Whether this browser can draw a w × h canvas: draw one pixel in the far corner and read it back. */
function fits(w: number, h: number) {
  if (w * h <= SAFE_AREA && w <= SAFE_SIDE && h <= SAFE_SIDE) return true
  if (w * h > 268_435_456 || w > 65_535 || h > 65_535) return false // beyond every browser
  const key = `${w}x${h}`
  if (!fitsCache.has(key)) {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')
    let ok = false
    try {
      ctx?.fillRect(w - 1, h - 1, 1, 1)
      ok = ctx?.getImageData(w - 1, h - 1, 1, 1).data[3] === 255
    } catch { /* too big */ }
    c.width = c.height = 0 // free it now
    fitsCache.set(key, ok)
  }
  return fitsCache.get(key)!
}

/** The scale actually used: the chosen one, or the biggest whole step under it that this browser can draw. */
function usable(w: number, h: number, scale: number) {
  for (let s = scale; s >= 1; s--) if (fits(Math.round(w * s), Math.round(h * s))) return s
  return Math.min(1, Math.sqrt(SAFE_AREA / (w * h)), SAFE_SIDE / w, SAFE_SIDE / h) // a giant tree: below 1x
}

export function SaveDialog({ open, onClose, options, onOptions, hasBadges, fileName, onError }: {
  open: boolean
  onClose: () => void
  options: SaveOptions
  onOptions: (o: SaveOptions) => void
  hasBadges: boolean
  fileName: (ext: string) => string
  onError: () => void
}) {
  const { t, i18n } = useTranslation()
  const flow = useReactFlow()
  const [busy, setBusy] = useState(false)
  const popup = useRef<HTMLDivElement>(null)
  const o = { ...SAVE_DEFAULTS, ...options } // options saved by an older version may lack newer fields
  const set = (patch: Partial<SaveOptions>) => onOptions({ ...o, ...patch })
  const solidOnly = o.format === 'jpg' || o.format === 'pdf'

  // The picture in CSS pixels, and where the tree sits in it.
  const frame = useMemo(() => {
    if (!open) return null
    if (o.area === 'screen') {
      const el = document.querySelector<HTMLElement>('.react-flow')!
      const { x, y, zoom } = flow.getViewport()
      return { width: el.clientWidth, height: el.clientHeight, transform: `translate(${x}px, ${y}px) scale(${zoom})` }
    }
    const b = flow.getNodesBounds(flow.getNodes())
    return { width: Math.ceil(b.width + PAD * 2), height: Math.ceil(b.height + PAD * 2), transform: `translate(${PAD - b.x}px, ${PAD - b.y}px)` }
  }, [open, o.area, flow])

  const scale = frame && o.format !== 'svg' ? usable(frame.width, frame.height, o.scale) : o.scale
  const px = (n: number) => Math.round(n * scale).toLocaleString(i18n.language)

  const save = async () => {
    if (!frame) return
    setBusy(true)
    const root = document.documentElement
    const cards = root.dataset.cards
    root.dataset.cards = o.cards // for the picture only; put back below
    root.dataset.hide = o.hide.join(' ')
    try {
      const el = document.querySelector<HTMLElement>('.react-flow__viewport')!
      const opts = {
        width: frame.width,
        height: frame.height,
        pixelRatio: scale,
        skipAutoScale: true, // we picked a scale this browser can draw (usable above)
        backgroundColor: o.transparent && !solidOnly ? undefined : getComputedStyle(document.body).backgroundColor,
        style: { width: `${frame.width}px`, height: `${frame.height}px`, transform: frame.transform },
        filter: (n: HTMLElement) => !(n instanceof Element && n.classList.contains('card-edit')),
      }
      if (o.format === 'pdf') {
        const { jsPDF } = await import('jspdf')
        const png = await toPng(el, opts)
        // CSS px → pt, kept under the PDF page limit of 14400 pt (200 inches).
        const k = Math.min(0.75, 14_400 / Math.max(frame.width, frame.height))
        const [w, h] = [frame.width * k, frame.height * k]
        const pdf = new jsPDF({ orientation: w > h ? 'landscape' : 'portrait', unit: 'pt', format: [w, h] })
        pdf.addImage(png, 'PNG', 0, 0, w, h, undefined, 'FAST') // default leaves the pixels nearly uncompressed (60 MB for a 2x tree)
        pdf.save(fileName('pdf'))
      } else {
        const url = await (o.format === 'png' ? toPng : o.format === 'jpg' ? toJpeg : toSvg)(el, { ...opts, quality: 0.92 })
        const a = document.createElement('a')
        a.href = url
        a.download = fileName(o.format)
        a.click()
      }
      onClose()
    } catch {
      onError()
    } finally {
      if (cards) root.dataset.cards = cards
      delete root.dataset.hide
      setBusy(false)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="ui-backdrop" />
        <Dialog.Popup ref={popup} initialFocus={popup} className="ui-popup ui-dialog save-dialog">
          <div className="save-head">
            <Dialog.Title className="ui-dialog-title">{t('save.title')}</Dialog.Title>
            <IconButton label={t('close')} onClick={onClose}>
              <X size={18} />
            </IconButton>
          </div>
          <div className="field">
            <span className="field-label">{t('save.area')}</span>
            <Segmented label={t('save.area')} value={o.area} onChange={(area) => set({ area })} options={[
              { value: 'all', label: t('save.areaAll') },
              { value: 'screen', label: t('save.areaScreen') },
            ]} />
          </div>
          <div className="field">
            <span className="field-label">{t('save.format')}</span>
            <Segmented label={t('save.format')} value={o.format} onChange={(format) => set({ format })} options={[
              { value: 'png', label: 'PNG' },
              { value: 'jpg', label: 'JPG' },
              { value: 'pdf', label: 'PDF' },
              { value: 'svg', label: 'SVG' },
            ]} />
            {o.format === 'svg' && <small className="field-hint">{t('save.svgHint')}</small>}
          </div>
          {o.format !== 'svg' && frame && (
            <label className="field">
              <span className="field-label save-scale">
                {t('save.resolution')}
                <span>{t('save.size', { scale: o.scale, width: px(frame.width), height: px(frame.height) })}</span>
              </span>
              <input type="range" min={1} max={MAX_SCALE} step={1} value={o.scale} onChange={(e) => set({ scale: Number(e.target.value) })} />
              {scale < o.scale && (
                <p className="warning" role="status">
                  <TriangleAlert size={16} />
                  {t('save.tooBig', { scale: o.scale, used: Math.round(scale * 100) / 100 })}
                </p>
              )}
            </label>
          )}
          {!solidOnly && (
            <div className="field">
              <span className="field-label">{t('save.background')}</span>
              <Segmented label={t('save.background')} value={o.transparent ? 'none' : 'solid'} onChange={(v) => set({ transparent: v === 'none' })} options={[
                { value: 'solid', label: t('save.backgroundSolid') },
                { value: 'none', label: t('save.backgroundNone') },
              ]} />
            </div>
          )}
          <div className="field">
            <span className="field-label">{t('app.cards')}</span>
            <Segmented label={t('app.cards')} value={o.cards} onChange={(cards) => set({ cards })} options={[
              { value: 'color', label: t('app.cardsColor') },
              { value: 'plain', label: t('app.cardsPlain') },
            ]} />
          </div>
          <fieldset className="field">
            <legend className="field-label">{t('save.show')}</legend>
            <div className="save-show">
              {(['rel', 'birth', 'death', ...(hasBadges ? ['badges' as const] : [])] as Part[]).map((part) => (
                <Checkbox key={part} checked={!o.hide.includes(part)} onChange={(on) => set({ hide: on ? o.hide.filter((h) => h !== part) : [...o.hide, part] })}>
                  {t(`save.part.${part}`)}
                </Checkbox>
              ))}
            </div>
          </fieldset>
          <div className="ui-dialog-actions">
            <Dialog.Close className="ui-button ghost">{t('cancel')}</Dialog.Close>
            <Button variant="primary" disabled={busy} onClick={save}>{busy ? t('save.saving') : t('save.save')}</Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
