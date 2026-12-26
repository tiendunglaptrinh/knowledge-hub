'use client'

import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'

import { deadlineState } from '@shared/deadline'
import type { Deadline, DeadlineKind } from '@shared/types'
import {
  WEEK_HEADER,
  addDays,
  addMonths,
  dayNumber,
  formatDay,
  formatDayLong,
  formatMonth,
  monthGrid,
  monthOf,
  relativeDay,
  weekdayShort,
} from '@/lib/days'
import { DEADLINE_KIND, DEADLINE_KINDS } from '@/lib/labels'
import { useStore } from '@/lib/store'
import { DeadlineDialog } from './DeadlineDialog'
import {
  Button,
  Empty,
  IconButton,
  Label,
  ScreenHeader,
  Section,
  Tabs,
  Tick,
  rowsClass,
} from './ui'

type Filter = DeadlineKind | 'all'

interface Row {
  deadline: Deadline
  /** Last day of the weekly series this row stands in for. */
  repeatsUntil?: string
}

export function DeadlineScreen() {
  const { deadlines, today, now } = useStore()
  const [filter, setFilter] = useState<Filter>('all')
  const [picked, setPicked] = useState<string | null>(null)
  const [showPast, setShowPast] = useState(false)
  const [editing, setEditing] = useState<Deadline | 'new' | null>(null)

  const shown = useMemo(
    () => deadlines.filter((deadline) => filter === 'all' || deadline.kind === filter),
    [deadlines, filter],
  )

  const groups = useMemo(() => {
    const soon = addDays(today, 7)
    const overdue: Row[] = []
    const current: Row[] = []
    const week: Row[] = []
    const later: Row[] = []
    const past: Row[] = []
    const seriesSeen = new Map<string, Row>()

    for (const deadline of shown) {
      const row: Row = { deadline }
      const state = deadlineState(deadline, today, now)
      if (state === 'overdue') overdue.push(row)
      else if (state === 'past') past.push(row)
      else if (state === 'today') current.push(row)
      else if (deadline.day <= soon) week.push(row)
      else {
        // Beyond next week a weekly class is one line, not fifteen.
        const first = deadline.seriesId ? seriesSeen.get(deadline.seriesId) : undefined
        if (first) first.repeatsUntil = deadline.day
        else {
          later.push(row)
          if (deadline.seriesId) seriesSeen.set(deadline.seriesId, row)
        }
      }
    }
    return { overdue, current, week, later, past: past.reverse() }
  }, [shown, today, now])

  const onPickedDay = picked ? shown.filter((deadline) => deadline.day === picked) : []
  const open = groups.overdue.length + groups.current.length + groups.week.length + groups.later.length

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader
        title="Deadline"
        actions={
          <Button id="btn-add-deadline" variant="primary" onClick={() => setEditing('new')}>
            <Plus className="size-4" aria-hidden />
            Thêm deadline
          </Button>
        }
      >
        <Tabs
          idPrefix="filter-deadline"
          label="Lọc theo loại"
          options={[
            { value: 'all' as Filter, label: 'Tất cả' },
            ...DEADLINE_KINDS.map((value) => ({ value: value as Filter, label: DEADLINE_KIND[value] })),
          ]}
          value={filter}
          onChange={setFilter}
        />
      </ScreenHeader>

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto px-5 pb-5 pt-3">
          {picked ? (
            <section>
              <div className="mb-3 flex items-center gap-3">
                <h2 className="text-sm font-semibold">{formatDayLong(picked)}</h2>
                <Button id="btn-clear-day" variant="quiet" onClick={() => setPicked(null)}>
                  Xem tất cả
                </Button>
              </div>
              {onPickedDay.length === 0 ? (
                <Empty title="Ngày này trống" />
              ) : (
                <Agenda rows={onPickedDay.map((deadline) => ({ deadline }))} onEdit={setEditing} />
              )}
            </section>
          ) : (
            <>
              {open === 0 && (
                <Empty title="Không có deadline nào sắp tới">
                  Thêm lịch thi, lịch học, lịch họp hoặc hạn nộp bài để theo dõi ở đây.
                </Empty>
              )}
              <Group title="Đã trễ" rows={groups.overdue} late onEdit={setEditing} />
              <Group title="Hôm nay" rows={groups.current} onEdit={setEditing} />
              <Group title="7 ngày tới" rows={groups.week} onEdit={setEditing} />
              <Group title="Sau đó" rows={groups.later} onEdit={setEditing} />

              {groups.past.length > 0 && (
                <>
                  <Button
                    id="btn-toggle-past"
                    variant="quiet"
                    className="-ml-1"
                    onClick={() => setShowPast(!showPast)}
                  >
                    {showPast ? 'Ẩn' : 'Xem'} {groups.past.length} mục đã xong hoặc đã qua
                  </Button>
                  {showPast && (
                    <div className="mt-2">
                      <Agenda rows={groups.past} onEdit={setEditing} />
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>

        <MonthCalendar deadlines={shown} picked={picked} onPick={setPicked} />
      </div>

      {editing && (
        <DeadlineDialog
          deadline={editing === 'new' ? null : editing}
          defaults={{ day: picked ?? today, kind: filter === 'all' ? 'submit' : filter }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function Group({
  title,
  rows,
  late,
  onEdit,
}: {
  title: string
  rows: Row[]
  late?: boolean
  onEdit: (deadline: Deadline) => void
}) {
  if (rows.length === 0) return null
  return (
    <Section title={title} count={rows.length} late={late ?? false}>
      <Agenda rows={rows} late={late} onEdit={onEdit} />
    </Section>
  )
}

function Agenda({
  rows,
  late,
  onEdit,
}: {
  rows: Row[]
  late?: boolean
  onEdit: (deadline: Deadline) => void
}) {
  return (
    <ul className={rowsClass}>
      {rows.map((row) => (
        <DeadlineRow
          key={row.deadline.id}
          row={row}
          late={late ?? false}
          onEdit={() => onEdit(row.deadline)}
        />
      ))}
    </ul>
  )
}

function DeadlineRow({
  row,
  late,
  onEdit,
}: {
  row: Row
  late: boolean
  onEdit: () => void
}) {
  const { updateDeadline, today } = useStore()
  const { deadline } = row
  const done = deadline.doneAt !== null
  const link = deadline.place && /^https?:\/\//.test(deadline.place) ? deadline.place : null

  return (
    <li id={`deadline-${deadline.id}`} className="flex items-start gap-1 py-1.5 pl-2 pr-3 first:rounded-t last:rounded-b hover:bg-card">
      <Tick
        id={`tick-deadline-${deadline.id}`}
        done={done}
        label={`Đã xong: ${deadline.title}`}
        onToggle={() => void updateDeadline({ id: deadline.id, done: !done })}
      />
      <div className="min-w-0 flex-1 py-1">
        <button
          id={`btn-edit-deadline-${deadline.id}`}
          onClick={onEdit}
          title="Bấm để sửa"
          className={`block max-w-full break-words text-left font-medium hover:underline
            ${done ? 'text-ink-3 line-through' : ''}`}
        >
          {deadline.title}
        </button>
        {(deadline.place || row.repeatsUntil) && (
          <p className="break-words text-xs text-ink-3">
            {link ? (
              <a href={link} target="_blank" rel="noreferrer" className="text-accent underline">
                Mở link
              </a>
            ) : (
              deadline.place
            )}
            {deadline.place && row.repeatsUntil && ', '}
            {row.repeatsUntil &&
              `${deadline.place ? 'lặp' : 'Lặp'} hằng tuần đến ${formatDay(row.repeatsUntil)}`}
          </p>
        )}
        {deadline.note && (
          <p className="whitespace-pre-wrap break-words text-xs text-ink-2">{deadline.note}</p>
        )}
      </div>
      <span className="flex shrink-0 items-center gap-3 pt-1.5">
        <span className="w-16">
          <Label>{DEADLINE_KIND[deadline.kind]}</Label>
        </span>
        <span className="w-[100px] text-right tabular-nums text-ink-2" title={formatDayLong(deadline.day)}>
          <span className="font-medium text-ink-1">
            {weekdayShort(deadline.day)} {formatDay(deadline.day)}
          </span>
          <span className="block text-xs">
            {deadline.time
              ? `${deadline.time}${deadline.endTime ? `–${deadline.endTime}` : ''}`
              : 'Cả ngày'}
          </span>
        </span>
        <span className="flex w-24 justify-end">
          {!done && (
            <Label tone={late ? 'alert' : deadline.day === today ? 'accent' : 'neutral'}>
              {relativeDay(deadline.day, today)}
            </Label>
          )}
        </span>
      </span>
    </li>
  )
}

/** The month at a glance; days with something on them are marked and clickable. */
function MonthCalendar({
  deadlines,
  picked,
  onPick,
}: {
  deadlines: Deadline[]
  picked: string | null
  onPick: (day: string | null) => void
}) {
  const { today } = useStore()
  const [month, setMonth] = useState(monthOf(today))

  const counts = new Map<string, number>()
  for (const { day, doneAt } of deadlines) {
    if (doneAt === null) counts.set(day, (counts.get(day) ?? 0) + 1)
  }

  return (
    <aside className="hidden w-[300px] shrink-0 overflow-y-auto py-4 pr-6 lg:block">
      <div className="rounded border border-line p-3">
      <div className="mb-1 flex items-center justify-between">
        <IconButton id="btn-prev-month" label="Tháng trước" onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft />
        </IconButton>
        <h2 className="font-semibold">{formatMonth(month)}</h2>
        <IconButton id="btn-next-month" label="Tháng sau" onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRight />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 text-center text-xs">
        {WEEK_HEADER.map((name) => (
          <span key={name} className="pb-1 font-sans text-xs text-ink-3">
            {name}
          </span>
        ))}
        {monthGrid(month).map((day) => {
          const count = counts.get(day) ?? 0
          const outside = monthOf(day) !== month
          return (
            <button
              key={day}
              id={`calendar-${day}`}
              onClick={() => onPick(picked === day ? null : day)}
              aria-pressed={picked === day}
              aria-label={`${formatDayLong(day)}${count > 0 ? `, ${count} deadline` : ''}`}
              className={`relative h-8 rounded tabular-nums transition
                ${outside ? 'opacity-40' : ''}
                ${
                  picked === day
                    ? 'bg-accent text-on-fill'
                    : 'text-ink-1 hover:bg-tint'
                }
                ${day === today && picked !== day ? 'ring-1 ring-inset ring-accent text-accent' : ''}`}
            >
              {dayNumber(day)}
              {count > 0 && (
                <span
                  aria-hidden
                  className={`absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full ${picked === day ? 'bg-on-fill' : 'bg-accent'}`}
                />
              )}
            </button>
          )
        })}
      </div>
      </div>
    </aside>
  )
}
