/**
 * Our UI kit: thin, styled wrappers over Base UI (behaviour, focus, keyboard, positioning).
 * Styling lives in styles.css under the `ui-*` classes; Base UI exposes state as data-* attributes.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react'
import { Autocomplete } from '@base-ui/react/autocomplete'
import { AlertDialog } from '@base-ui/react/alert-dialog'
import { Button as BaseButton } from '@base-ui/react/button'
import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox'
import { Drawer } from '@base-ui/react/drawer'
import { Input as BaseInput } from '@base-ui/react/input'
import { Toast } from '@base-ui/react/toast'
import { Menu as BaseMenu } from '@base-ui/react/menu'
import { Popover } from '@base-ui/react/popover'
import { Select as BaseSelect } from '@base-ui/react/select'
import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { Toggle } from '@base-ui/react/toggle'
import { ToggleGroup } from '@base-ui/react/toggle-group'
import { Tooltip } from '@base-ui/react/tooltip'
import { Check, ChevronRight, ChevronsUpDown, X } from 'lucide-react'

type Side = 'top' | 'bottom' | 'left' | 'right'
type Align = 'start' | 'center' | 'end'

// Popups are portalled, but React events still bubble through the React tree (into a card's
// onClick, for example), so they stop here.
const stop = (e: React.SyntheticEvent) => e.stopPropagation()

type Variant = 'default' | 'primary' | 'ghost' | 'danger' | 'icon'

/** The one button. `variant` picks the look; everything else is a normal button prop. */
export function Button({ variant = 'default', className = '', ...props }: { variant?: Variant } & React.ComponentProps<'button'>) {
  return <BaseButton type="button" className={`ui-button ${variant} ${className}`} {...props} />
}

/** A text input, optionally with an icon inside on the left. */
export function Input({ icon, className = '', ...props }: { icon?: ReactNode } & React.ComponentProps<'input'>) {
  const input = <BaseInput className={`ui-input ${className}`} {...(props as object)} />
  return icon ? (
    <span className="ui-input-icon">
      {icon}
      {input}
    </span>
  ) : (
    input
  )
}

/** Wraps the app once: tooltip timing and the toast queue. */
export function UIProvider({ children }: { children: ReactNode }) {
  return (
    <Tooltip.Provider delay={400}>
      <Toast.Provider timeout={4000} limit={3}>
        {children}
        <Toast.Portal>
          <Toast.Viewport className="ui-toasts">
            <ToastList />
          </Toast.Viewport>
        </Toast.Portal>
      </Toast.Provider>
    </Tooltip.Provider>
  )
}

function ToastList() {
  const { toasts } = Toast.useToastManager()
  return toasts.map((t) => (
    <Toast.Root key={t.id} toast={t} className="ui-toast">
      <Toast.Content className="ui-toast-content">
        <Toast.Description />
        {t.actionProps && <Toast.Action className="ui-toast-action" />}
        <Toast.Close className="ui-button icon" aria-label={t.data?.closeLabel}>
          <X size={16} />
        </Toast.Close>
      </Toast.Content>
    </Toast.Root>
  ))
}

/** Returns a function that shows a short message, optionally with one action button (like Undo). */
export function useToast() {
  const manager = Toast.useToastManager()
  return (message: string, closeLabel?: string, action?: { label: string; onClick: () => void }) => {
    const id = manager.add({
      description: message,
      data: { closeLabel },
      timeout: action ? 7000 : undefined, // more time to reach for Undo
      actionProps: action && {
        children: action.label,
        onClick: () => {
          action.onClick()
          manager.close(id)
        },
      },
    })
  }
}

const PHONE = '(max-width: 640px)'
const subscribe = (cb: () => void) => {
  const mq = matchMedia(PHONE)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
const usePhone = () => useSyncExternalStore(subscribe, () => matchMedia(PHONE).matches)

/**
 * A side panel that slides in from the right (a bottom sheet you can swipe down on phones).
 * Non-modal: the tree behind it stays usable, so clicking another card just swaps the content.
 */
export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const phone = usePhone()
  return (
    <Drawer.Root open={open} onOpenChange={(o) => !o && onClose()} modal={false} disablePointerDismissal swipeDirection={phone ? 'down' : 'right'}>
      <Drawer.Portal>
        <Drawer.Viewport className={`ui-sheet-viewport ${phone ? 'bottom' : 'side'}`}>
          <Drawer.Popup className="ui-sheet">
            {phone && <div className="ui-sheet-handle" />}
            <Drawer.Content className="ui-sheet-content">{children}</Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

/** The sheet's heading, announced as the panel's name. */
export const SheetTitle = ({ children }: { children: ReactNode }) => <Drawer.Title className="ui-sheet-title">{children}</Drawer.Title>

/** A tooltip on any single element (usually an icon button). The label is also its accessible name. */
export function Tip({ label, side = 'bottom', children }: { label: string; side?: Side; children: ReactElement }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} aria-label={label} />
      <Tooltip.Portal>
        <Tooltip.Positioner side={side} sideOffset={6} className="ui-layer">
          <Tooltip.Popup className="ui-tooltip">{label}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

/** An icon button with a tooltip. */
export function IconButton({ label, side, ...props }: { label: string; side?: Side } & React.ComponentProps<'button'>) {
  return (
    <Tip label={label} side={side}>
      <Button variant="icon" {...props} />
    </Tip>
  )
}

interface MenuProps {
  /** The trigger button's content (usually an icon). */
  trigger: ReactNode
  label: string
  className?: string
  side?: Side
  align?: Align
  /** A tooltip naming an icon-only trigger; leave it off when the trigger shows text. */
  tip?: boolean
  /** Gap between trigger and menu. A trigger inside the toolbar passes more, so the menu clears the bar. */
  offset?: number
  children: ReactNode
}

export function Menu({ trigger, label, className = 'ui-button icon', side = 'bottom', align = 'end', tip = true, offset = 8, children }: MenuProps) {
  const button = (
    <BaseMenu.Trigger className={className} aria-label={label} onClick={stop}>
      {trigger}
    </BaseMenu.Trigger>
  )
  return (
    <BaseMenu.Root>
      {tip ? (
        <Tip label={label} side="top">
          {button}
        </Tip>
      ) : (
        button
      )}
      <BaseMenu.Portal>
        <BaseMenu.Positioner side={side} align={align} sideOffset={offset} collisionPadding={12} className="ui-layer">
          <BaseMenu.Popup className="ui-popup ui-menu" onClick={stop}>
            {children}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  )
}

export function MenuItem({ icon, children, onClick, danger, disabled }: { icon?: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <BaseMenu.Item className={`ui-item ${danger ? 'danger' : ''}`} onClick={onClick} disabled={disabled}>
      {icon}
      <span>{children}</span>
    </BaseMenu.Item>
  )
}

/** A compact menu item, for several actions on one row. */
export function MenuChip({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <BaseMenu.Item className="ui-chip" onClick={onClick}>
      {children}
    </BaseMenu.Item>
  )
}

export function MenuGroup({ label, children }: { label?: ReactNode; children: ReactNode }) {
  return (
    <BaseMenu.Group className="ui-group">
      {label && <BaseMenu.GroupLabel className="ui-group-label">{label}</BaseMenu.GroupLabel>}
      {children}
    </BaseMenu.Group>
  )
}

/** An item that opens a nested menu beside it (hover, or tap/arrow keys). */
export function Submenu({ icon, label, children }: { icon?: ReactNode; label: ReactNode; children: ReactNode }) {
  return (
    <BaseMenu.SubmenuRoot>
      <BaseMenu.SubmenuTrigger className="ui-item">
        {icon}
        <span>{label}</span>
        <ChevronRight size={16} className="ui-sub-chevron" />
      </BaseMenu.SubmenuTrigger>
      <BaseMenu.Portal>
        {/* Past the parent menu's padding and border (7px) plus a 6px gap; first item level with the trigger. */}
        <BaseMenu.Positioner sideOffset={13} alignOffset={-7} collisionPadding={12} className="ui-layer">
          <BaseMenu.Popup className="ui-popup ui-menu" onClick={stop}>
            {children}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.SubmenuRoot>
  )
}

export const MenuSeparator = () => <BaseMenu.Separator className="ui-separator" />

/** One-of-many buttons (mode switch, madhhab, gender). Never lets the value become empty. */
export function Segmented<T extends string>({ value, onChange, options, label, className = '', disabled }: {
  value: T
  onChange: (v: T) => void
  /** tip: a tooltip on the option (e.g. its keyboard shortcut) */
  options: { value: T; label: ReactNode; icon?: ReactNode; className?: string; tip?: string }[]
  label: string
  className?: string
  disabled?: boolean
}) {
  // The pressed look is one indicator behind the buttons that slides to the pressed one, so it
  // needs that button's place: measured now, and again whenever a button changes size (language, narrow screens).
  const group = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = group.current
    if (!el) return
    const place = () => {
      const b = el.querySelector<HTMLElement>('[data-pressed]')
      if (!b) return
      el.style.setProperty('--x', `${b.offsetLeft}px`)
      el.style.setProperty('--w', `${b.offsetWidth}px`)
    }
    place()
    const ro = new ResizeObserver(place)
    for (const b of el.children) ro.observe(b)
    return () => ro.disconnect()
  }, [value])
  return (
    <ToggleGroup ref={group} className={`ui-segmented ${className}`} value={[value]} onValueChange={(v) => v[0] && onChange(v[0] as T)} aria-label={label} disabled={disabled}>
      {/* Each option is named even when narrow screens hide its label and leave only the icon. */}
      {options.map((o) => {
        const toggle = (
          <Toggle key={o.value} value={o.value} className={o.className} aria-label={typeof o.label === 'string' ? o.label : undefined}>
            {o.icon}
            <span>{o.label}</span>
          </Toggle>
        )
        return o.tip ? <Tip key={o.value} label={o.tip}>{toggle}</Tip> : toggle
      })}
    </ToggleGroup>
  )
}

export function Switch({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="ui-switch">
      <BaseSwitch.Root className="ui-switch-track" checked={checked} onCheckedChange={onChange}>
        <BaseSwitch.Thumb className="ui-switch-thumb" />
      </BaseSwitch.Root>
      <span>{children}</span>
    </label>
  )
}

export function Checkbox({ checked, onChange, disabled, hint, children }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className={`ui-checkbox ${disabled ? 'disabled' : ''}`}>
      <BaseCheckbox.Root className="ui-checkbox-box" checked={checked} onCheckedChange={onChange} disabled={disabled}>
        <BaseCheckbox.Indicator className="ui-checkbox-mark">
          <Check size={12} strokeWidth={3} />
        </BaseCheckbox.Indicator>
      </BaseCheckbox.Root>
      <span>
        {children}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  )
}

export function Select<T extends string>({ value, onChange, items, label, placeholder, className = '' }: {
  value: T | null
  onChange: (v: T) => void
  items: { value: T; label: string }[]
  label: string
  placeholder?: string
  className?: string
}) {
  return (
    <BaseSelect.Root items={items} value={value} onValueChange={(v) => v && onChange(v as T)}>
      <BaseSelect.Trigger className={`ui-select ${className}`} aria-label={label}>
        <BaseSelect.Value placeholder={placeholder} />
        <BaseSelect.Icon className="ui-select-icon">
          <ChevronsUpDown size={14} />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner sideOffset={4} className="ui-layer">
          <BaseSelect.Popup className="ui-popup ui-menu">
            <BaseSelect.List>
              {items.map((i) => (
                <BaseSelect.Item key={i.value} value={i.value} className="ui-item ui-option">
                  <BaseSelect.ItemIndicator className="ui-check" keepMounted>
                    <Check size={14} />
                  </BaseSelect.ItemIndicator>
                  <BaseSelect.ItemText>{i.label}</BaseSelect.ItemText>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  )
}

/** A small popover that opens on hover and on tap (tooltips don't open on touch). */
export function HoverCard({ trigger, className, label, children }: { trigger: ReactNode; className: string; label: string; children: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger openOnHover delay={150} className={className} aria-label={label} onClick={stop} nativeButton={false} render={<span />}>
        {trigger}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" sideOffset={6} className="ui-layer">
          <Popover.Popup className="ui-tooltip">{children}</Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** A confirmation dialog, replacing window.confirm(). Controlled: render it with open=true to ask. */
export function Confirm({ open, title, description, confirmLabel, cancelLabel, danger, onConfirm, onClose }: {
  open: boolean
  title: string
  description?: string
  confirmLabel: string
  cancelLabel: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop forceRender className="ui-backdrop" />
        <AlertDialog.Popup className="ui-popup ui-dialog">
          <AlertDialog.Title className="ui-dialog-title">{title}</AlertDialog.Title>
          {description && <AlertDialog.Description className="ui-dialog-text">{description}</AlertDialog.Description>}
          <div className="ui-dialog-actions">
            <AlertDialog.Close className="ui-button ghost">{cancelLabel}</AlertDialog.Close>
            <Button
              variant={danger ? 'danger' : 'primary'}
              onClick={() => {
                onConfirm()
                onClose()
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}

/** A search field with a filtered dropdown of ids. Picking one calls onPick and clears the field. */
export function SearchBox({ items, toText, render, onPick, placeholder, empty, icon, shortcut, className = '' }: {
  items: string[]
  toText: (item: string) => string
  render: (item: string) => ReactNode
  onPick: (item: string) => void
  placeholder: string
  empty: string
  icon?: ReactNode
  /** The key that focuses the field, shown inside it until it's in use */
  shortcut?: string
  className?: string
}) {
  const [query, setQuery] = useState('')
  return (
    <Autocomplete.Root items={items} itemToStringValue={toText} value={query} onValueChange={(v, d) => setQuery(d.reason === 'item-press' ? '' : v)} limit={30}>
      <span className={`ui-input-icon ${className}`}>
        {icon}
        <Autocomplete.Input className="ui-input" placeholder={placeholder} aria-label={placeholder} aria-keyshortcuts={shortcut} />
        {shortcut && <kbd className="ui-kbd">{shortcut}</kbd>}
      </span>
      <Autocomplete.Portal>
        {/* The search sits in the toolbar: 9px from the input to the bar's edge, then an 8px gap. */}
        <Autocomplete.Positioner sideOffset={17} className="ui-layer">
          <Autocomplete.Popup className="ui-popup ui-menu ui-search">
            <Autocomplete.Empty className="ui-empty">{empty}</Autocomplete.Empty>
            <Autocomplete.List>
              {(item: string) => (
                <Autocomplete.Item
                  key={item}
                  value={item}
                  className="ui-item"
                  onClick={() => onPick(item)}
                >
                  {render(item)}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  )
}

/**
 * The floating hint over the canvas. When its words change, the old ones fade out on top while the
 * new ones fade in and the box resizes, all at once; it keeps its last words while it fades away (styles.css).
 */
export function Hint({ text }: { text: string | null }) {
  const { shown, old } = useSwap(text, text)
  const box = useRef<HTMLDivElement>(null)
  const measure = useRef<HTMLSpanElement>(null)
  // Coming back from hidden: the box fades in at its new size and with its new words in place.
  // Only the fade plays, so it moves the same way going in as going out.
  const wasShown = useRef(!!text)
  useEffect(() => {
    wasShown.current = !!text
  })
  const appearing = !!text && !wasShown.current
  // An explicit width (from an unwrapped copy of the words), so the box can animate to the new one.
  // One line, unless the screen is too narrow: then it takes the room there is and wraps.
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !measure.current || !el.parentElement) return
    const natural = Math.ceil(measure.current.getBoundingClientRect().width) + 32 // + the side padding
    const room = el.parentElement.clientWidth - 32
    if (appearing) {
      // Size it without the width transition (.sized-now), then put the transition back.
      el.classList.add('sized-now')
      requestAnimationFrame(() => el.classList.remove('sized-now'))
    }
    el.style.width = `${Math.min(natural, room)}px`
    el.classList.toggle('wraps', natural > room)
  }, [shown, appearing])
  return (
    <div ref={box} className={`hint ${text ? 'shown' : ''}`}>
      {/* Keyed by the words: the old span is the same element as before, so it fades from where it was. */}
      {old && !appearing && (
        <span key={old} className="hint-text old" aria-hidden>
          {old}
        </span>
      )}
      <span key={shown} className={`hint-text ${appearing ? 'now' : ''}`}>
        {shown}
      </span>
      <span ref={measure} className="hint-measure" aria-hidden>
        {shown}
      </span>
    </div>
  )
}

/**
 * For crossfading a value that changes: what to show now, and the value it replaced while that
 * fades out (200ms, matching styles.css). `key` says when it's a different value; null keeps the
 * last one (so a hint keeps its words while it fades away). Updated during render, not in an
 * effect, so the old value never leaves the page for a frame.
 */
export function useSwap<T>(value: T, key: string | null) {
  const [now, setNow] = useState({ value, key })
  const [old, setOld] = useState<T | null>(null)
  if (key !== null && key !== now.key) {
    if (now.key !== null) setOld(now.value)
    setNow({ value, key })
  } else if (key !== null && value !== now.value) setNow({ value, key }) // same thing, fresh copy
  useEffect(() => {
    if (old === null) return
    const timer = setTimeout(() => setOld(null), 200)
    return () => clearTimeout(timer)
  }, [old])
  return { shown: now.value, old }
}
