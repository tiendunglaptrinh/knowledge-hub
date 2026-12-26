'use client'

import { CalendarClock, ChartColumn, ListChecks, NotebookPen, Settings, type LucideIcon } from 'lucide-react'

import { deadlineState } from '@shared/deadline'
import { dayNumber, formatDayLong, monthNumber, weekday } from '@/lib/days'
import { useStore, type View } from '@/lib/store'

const ITEMS: { view: View; label: string; icon: LucideIcon }[] = [
  { view: 'deadlines', label: 'Deadline', icon: CalendarClock },
  { view: 'checklists', label: 'Checklist', icon: ListChecks },
  { view: 'notes', label: 'Notes', icon: NotebookPen },
  { view: 'stats', label: 'Thống kê', icon: ChartColumn },
]

/** Today at the top, then the four destinations. */
export function Sidebar() {
  const { view, show, showDay, today, now, deadlines } = useStore()

  const pressing = deadlines.filter((deadline) =>
    ['overdue', 'today'].includes(deadlineState(deadline, today, now)),
  ).length

  return (
    <aside className="flex w-[212px] shrink-0 flex-col border-r border-line px-2.5">
      <button
        id="btn-today"
        onClick={() => showDay(today)}
        aria-label={`Mở checklist hôm nay, ${formatDayLong(today)}`}
        className="mb-3 mt-3 flex items-center gap-2.5 rounded px-2 py-1.5 text-left transition hover:bg-tint"
      >
        <span className="flex size-7 items-center justify-center rounded bg-accent text-[13px] font-semibold text-on-fill">
          {dayNumber(today)}
        </span>
        <span>
          <span className="block font-semibold leading-4">{weekday(today)}</span>
          <span className="block text-[11px] leading-4 text-ink-3">
            Tháng {monthNumber(today)}, {today.slice(0, 4)}
          </span>
        </span>
      </button>

      <nav className="flex flex-1 flex-col gap-0.5">
        {ITEMS.map((item) => (
          <NavItem
            key={item.view}
            {...item}
            active={view === item.view}
            count={item.view === 'deadlines' ? pressing : 0}
            onClick={() => show(item.view)}
          />
        ))}
        <span className="flex-1" />
        <NavItem
          view="settings"
          label="Cài đặt"
          icon={Settings}
          active={view === 'settings'}
          count={0}
          onClick={() => show('settings')}
        />
        <span className="h-4" />
      </nav>
    </aside>
  )
}

function NavItem({
  view,
  label,
  icon: Icon,
  active,
  count,
  onClick,
}: {
  view: View
  label: string
  icon: LucideIcon
  active: boolean
  count: number
  onClick: () => void
}) {
  return (
    <button
      id={`nav-${view}`}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`relative flex min-h-[30px] items-center gap-2.5 rounded px-2.5 text-left transition
        ${active ? 'bg-accent-soft font-medium text-accent' : 'text-ink-2 hover:bg-tint hover:text-ink-1'}`}
    >
      {active && <span aria-hidden className="absolute left-0 top-2 h-3.5 w-0.5 rounded-full bg-accent" />}
      <Icon className={`size-4 shrink-0 ${active ? 'text-accent' : ''}`} aria-hidden />
      <span className="flex-1">{label}</span>
      {count > 0 && (
        <span
          title={`${count} deadline hôm nay hoặc đã trễ`}
          className="rounded-full bg-alert px-1.5 text-center text-[11px] font-semibold leading-4 text-on-fill"
        >
          {count}
        </span>
      )}
    </button>
  )
}
