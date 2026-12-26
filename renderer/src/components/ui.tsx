'use client'

/**
 * Shared primitives. Hand-written: the whole set is shorter than the
 * configuration a component library would need.
 *
 * Interactive elements take an `id`; those ids are what scripts/screenshot.ts
 * drives the application with.
 */

import { Check, ChevronRight, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

// ---------------------------------------------------------------------------
// Buttons and fields
// ---------------------------------------------------------------------------

const BUTTON = {
  primary: 'bg-accent text-on-fill hover:brightness-110',
  plain: 'border border-neutral-line text-ink-1 hover:bg-tint',
  quiet: 'text-ink-2 hover:bg-tint hover:text-ink-1',
  danger: 'text-alert hover:bg-alert-soft',
  'danger-solid': 'bg-alert text-on-fill hover:brightness-110',
}

export function Button({
  id,
  children,
  onClick,
  variant = 'plain',
  disabled,
  type = 'button',
  title,
  className = '',
}: {
  id: string
  children: ReactNode
  onClick?: () => void
  variant?: keyof typeof BUTTON
  disabled?: boolean
  type?: 'button' | 'submit'
  title?: string
  className?: string
}) {
  return (
    <button
      id={id}
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2.5
        py-1 font-medium transition disabled:cursor-not-allowed disabled:opacity-45
        ${BUTTON[variant]} ${className}`}
    >
      {children}
    </button>
  )
}

/** An icon with no visible text, so the label is not optional. */
export function IconButton({
  id,
  label,
  onClick,
  pressed,
  danger,
  disabled,
  children,
}: {
  id: string
  label: string
  onClick: () => void
  pressed?: boolean
  danger?: boolean
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      id={id}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={`flex size-7 shrink-0 items-center justify-center rounded transition hover:bg-tint
        disabled:opacity-35 [&_svg]:size-4
        ${danger ? 'text-ink-3 hover:text-alert' : pressed ? 'text-accent' : 'text-ink-3 hover:text-ink-1'}`}
    >
      {children}
    </button>
  )
}

export const inputClass =
  'w-full rounded border border-field bg-page px-2 py-1.5 text-ink-1 hover:bg-desk ' +
  'placeholder:text-ink-3 focus:border-accent focus:bg-page'

export function Field({
  id,
  label,
  optional,
  children,
}: {
  id: string
  label: string
  optional?: boolean
  children: ReactNode
}) {
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-ink-2">
        {label}
        {optional && <span className="font-normal text-ink-3"> (không bắt buộc)</span>}
      </label>
      {children}
    </div>
  )
}

/** A row of mutually exclusive choices. */
export function Choice<T extends string>({
  idPrefix,
  label,
  options,
  value,
  onChange,
}: {
  idPrefix: string
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option.value}
          id={`${idPrefix}-${option.value}`}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-[30px] rounded border px-2.5 py-0.5 transition ${
            option.value === value
              ? 'border-accent bg-accent-soft font-medium text-accent'
              : 'border-line text-ink-2 hover:bg-tint'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function Tick({
  id,
  done,
  label,
  small,
  onToggle,
}: {
  id: string
  done: boolean
  label: string
  small?: boolean
  onToggle: () => void
}) {
  return (
    // The button is larger than the box it draws, so it is easy to hit.
    <button
      id={id}
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={onToggle}
      className="group/tick flex size-7 shrink-0 items-center justify-center rounded"
    >
      <span
        className={`flex items-center justify-center rounded-[3px] border transition
          size-3.5
          ${
            done
              ? 'border-accent bg-accent text-on-fill'
              : 'border-field bg-page text-transparent group-hover/tick:border-accent'
          }`}
      >
        <Check className="size-2.5" strokeWidth={3.5} aria-hidden />
      </span>
    </button>
  )
}

/** A small coloured word: a status, a kind, how late something is. */
export function Label({ tone = 'neutral', children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return (
    <span className={`inline-block shrink-0 whitespace-nowrap rounded-[3px] border px-1 text-[11px] font-medium leading-4 ${TONE[tone]}`}>
      {children}
    </span>
  )
}

export const TONE = {
  neutral: 'border-neutral-line text-ink-1',
  accent: 'border-doing-line text-doing',
  ok: 'border-ok-line text-ok',
  alert: 'border-alert/60 text-alert',
}

/** Title, actions on the right, and an optional row of tabs underneath. */
export function ScreenHeader({
  title,
  actions,
  children,
}: {
  title: string
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="shrink-0 border-b border-line px-5 pt-3">
      <div className="flex min-h-8 items-center justify-between gap-4 pb-1">
        <h1 id="screen-title" className="text-[17px] font-semibold">
          {title}
        </h1>
        {actions}
      </div>
      {children}
    </header>
  )
}

/** The views of a screen, or its filters. */
export function Tabs<T extends string>({
  idPrefix,
  label,
  options,
  value,
  onChange,
}: {
  idPrefix: string
  label: string
  options: readonly { value: T; label: string; icon?: LucideIcon }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="-mb-px flex gap-4">
      {options.map((option) => (
        <button
          key={option.value}
          id={`${idPrefix}-${option.value}`}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`flex items-center gap-1.5 border-b-2 pb-1.5 pt-1 font-medium transition ${
            option.value === value
              ? 'border-accent text-accent'
              : 'border-transparent text-ink-2 hover:border-line hover:text-ink-1'
          }`}
        >
          {option.icon && <option.icon className="size-3.5" aria-hidden />}
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** A titled group that folds, with its rows in one bordered box. */
export function Section({
  title,
  hint,
  count,
  late,
  action,
  children,
}: {
  title: string
  hint?: string
  count?: ReactNode
  late?: boolean
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <details open className="group/section mb-5">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded py-1">
        <ChevronRight className="size-4 shrink-0 text-ink-3 transition group-open/section:rotate-90" aria-hidden />
        <h2 className={`font-semibold ${late ? 'text-alert' : ''}`}>{title}</h2>
        {hint && <span className="text-ink-3">{hint}</span>}
        {count !== undefined && <span className="text-ink-3">{count}</span>}
        {action && <span className="ml-auto">{action}</span>}
      </summary>
      <div className="mt-1">{children}</div>
    </details>
  )
}

/** The bordered box rows sit in. */
export const rowsClass = 'divide-y divide-line rounded border border-line empty:hidden'

export function ProgressBar({
  done,
  total,
  label,
  className = '',
}: {
  done: number
  total: number
  label: string
  className?: string
}) {
  const percent = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <div
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={`h-[5px] overflow-hidden rounded-full bg-track ${className}`}
    >
      <div className="h-full bg-done transition-[width]" style={{ width: `${percent}%` }} />
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-16 text-center">
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-ink-2">{children}</div>}
    </div>
  )
}

export function ErrorBanner({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div
      id="message-error"
      role="alert"
      className="mx-6 mt-4 flex items-center gap-3 rounded border border-alert bg-alert-soft py-1 pl-4 pr-1"
    >
      <p className="flex-1">{message}</p>
      <IconButton id="btn-dismiss-error" label="Đóng thông báo" onClick={onDismiss}>
        <X />
      </IconButton>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Dialogs
// ---------------------------------------------------------------------------

/**
 * Built on `<dialog>`: focus stays inside, the page behind is inert, and focus
 * returns to where it was on close — all from the platform.
 */
export function Modal({
  id,
  title,
  onClose,
  onSubmit,
  children,
  footer,
}: {
  id: string
  title: string
  onClose: () => void
  onSubmit: () => void
  children: ReactNode
  footer: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    // The platform would focus the close button. A form starts at its first
    // field, a question at the answer that changes nothing.
    const first = dialog?.querySelector<HTMLElement>('input, textarea, [data-footer] button')
    first?.focus()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      id={id}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className="panel m-auto w-full max-w-xl p-0 text-ink-1 shadow-2xl backdrop:bg-black/60"
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
        className="flex max-h-[85vh] flex-col"
      >
        <div className="flex items-center justify-between py-3 pl-6 pr-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <IconButton id={`${id}-close`} label="Đóng" onClick={onClose}>
            <X />
          </IconButton>
        </div>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-6 pb-5 pt-1">{children}</div>
        <div data-footer className="border-t border-line flex justify-end gap-2 px-6 py-3">{footer}</div>
      </form>
    </dialog>
  )
}

/** Names the thing being deleted, so a click on the wrong row is visible. */
export function ConfirmDialog({
  id,
  title,
  body,
  confirmLabel,
  extra,
  onConfirm,
  onCancel,
}: {
  id: string
  title: string
  body: string
  confirmLabel: string
  extra?: ReactNode
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Modal
      id={id}
      title={title}
      onClose={onCancel}
      onSubmit={onConfirm}
      footer={
        <>
          <Button id={`${id}-cancel`} onClick={onCancel}>
            Giữ lại
          </Button>
          {extra}
          <Button id={`${id}-confirm`} variant="danger-solid" type="submit">
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="break-words">{body}</p>
    </Modal>
  )
}
