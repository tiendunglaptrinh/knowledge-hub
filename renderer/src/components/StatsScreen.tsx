'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import type { DayProgress } from '@shared/types'
import { addMonths, dayNumber, daysOfMonth, formatDayLong, formatMonth, monthOf } from '@/lib/days'
import { useStore } from '@/lib/store'
import { Empty, IconButton, ProgressBar, ScreenHeader, Section, Tabs, rowsClass } from './ui'

/** One column of the chart and one row of the table under it. */
interface Slot {
  /** `YYYY-MM-DD` or `YYYY-MM`. */
  key: string
  tick: string
  label: string
  done: number
  total: number
}

const percent = (done: number, total: number) => (total > 0 ? Math.round((done / total) * 100) : 0)

export function StatsScreen() {
  const { stats, statsPeriod, showStats, showDay, modules, today } = useStore()
  const { by, period } = statsPeriod

  const step = (count: number) =>
    showStats({ by, period: by === 'day' ? addMonths(period, count) : String(Number(period) + count) })

  const slots = stats ? (by === 'day' ? daySlots(period, stats.daily.days) : monthSlots(period, stats.daily.days)) : []
  const filled = slots.filter((slot) => slot.total > 0)
  const done = filled.reduce((sum, slot) => sum + slot.done, 0)
  const total = filled.reduce((sum, slot) => sum + slot.total, 0)
  const name = by === 'day' ? formatMonth(period) : `Năm ${period}`

  const openSlot = (slot: Slot) =>
    by === 'day' ? showDay(slot.key) : showStats({ by: 'day', period: slot.key })

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader
        title="Thống kê"
        actions={
          <div className="flex items-center">
            <IconButton id="btn-stats-prev" label={by === 'day' ? 'Tháng trước' : 'Năm trước'} onClick={() => step(-1)}>
              <ChevronLeft />
            </IconButton>
            <span id="stats-period" className="min-w-32 text-center font-semibold">
              {name}
            </span>
            <IconButton id="btn-stats-next" label={by === 'day' ? 'Tháng sau' : 'Năm sau'} onClick={() => step(1)}>
              <ChevronRight />
            </IconButton>
          </div>
        }
      >
        <Tabs
          idPrefix="stats-by"
          label="Xem theo"
          options={[
            { value: 'day', label: 'Theo ngày' },
            { value: 'month', label: 'Theo tháng' },
          ]}
          value={by}
          onChange={(next) => {
            if (next === by) return
            const year = period.slice(0, 4)
            showStats(
              next === 'month'
                ? { by: next, period: year }
                : { by: next, period: year === today.slice(0, 4) ? monthOf(today) : `${year}-01` },
            )
          }}
        />
      </ScreenHeader>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-3">
        {stats && (
          <div>
            <section className="mb-5 rounded border border-line px-5 pb-3 pt-4">
              {total === 0 ? (
                <Empty title={`${name} chưa có checklist ngày nào`} />
              ) : (
                <>
                  <p id="stats-summary" className="mb-5 text-sm font-semibold leading-6">
                    Xong <strong className="font-semibold text-accent">{percent(done, total)}%</strong>, {done} trên {total}{' '}
                    việc trong {stats.daily.checklistCount} ngày có checklist
                  </p>
                  <Columns slots={slots} onOpen={openSlot} />
                </>
              )}
            </section>

            {filled.length > 0 && (
              <Section title={by === 'day' ? 'Từng ngày' : 'Từng tháng'}>
                <Rows
                  rows={[...filled].reverse().map((slot) => ({
                    id: slot.key,
                    label: slot.label,
                    done: slot.done,
                    total: slot.total,
                    onOpen: () => openSlot(slot),
                  }))}
                />
              </Section>
            )}

            <Modules modules={modules} />
          </div>
        )}
      </div>
    </div>
  )
}

function Modules({ modules }: { modules: ReturnType<typeof useStore>['modules'] }) {
  const { show, showModules, openModule } = useStore()
  if (modules.length === 0) return null

  return (
    <Section title="Module" hint="Tiến độ đến hiện tại, không theo tháng đang xem">
      <Rows
        rows={modules.map((module) => ({
          id: module.id,
          label: module.title ?? '',
          done: module.progress.done,
          total: module.progress.total,
          onOpen: () => {
            show('checklists')
            showModules()
            void openModule(module.id)
          },
        }))}
      />
    </Section>
  )
}

function Rows({
  rows,
}: {
  rows: { id: string; label: string; done: number; total: number; onOpen: () => void }[]
}) {
  return (
    <ul className={rowsClass}>
      {rows.map((row) => (
        <li key={row.id}>
          <button
            id={`stats-row-${row.id}`}
            onClick={row.onOpen}
            className="flex w-full items-center gap-5 px-3 py-1.5 text-left transition hover:bg-card"
          >
            <span className="min-w-0 flex-1 break-words">{row.label}</span>
            <ProgressBar done={row.done} total={row.total} label={row.label} className="w-48" />
            <span className="w-16 text-right text-sm font-medium tabular-nums text-ink-2">
              {row.done}/{row.total}
            </span>
            <span className="w-12 text-right text-sm font-medium tabular-nums">
              {percent(row.done, row.total)}%
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** An axis top that divides into whole tasks at the halfway line. */
function niceMax(value: number): number {
  for (const candidate of [2, 4, 6, 10, 20, 30, 40, 60, 80, 100]) if (value <= candidate) return candidate
  return Math.ceil(value / 100) * 100
}

/**
 * Done stacked under not-done, one column per day or month. The rows below
 * carry the same numbers as text, so nothing depends on reading the chart.
 */
function Columns({ slots, onOpen }: { slots: Slot[]; onOpen: (slot: Slot) => void }) {
  const [active, setActive] = useState<Slot | null>(null)
  const max = niceMax(Math.max(...slots.map((slot) => slot.total)))

  return (
    <div>
      <div className="mb-3 flex min-h-6 flex-wrap items-center gap-x-5 text-ink-2">
        <Key className="bg-done" label="Đã xong" />
        <Key className="bg-track" label="Chưa xong" />
        <span id="stats-readout" aria-live="polite" className="ml-auto text-ink-1">
          {active &&
            (active.total > 0
              ? `${active.label}: xong ${active.done}/${active.total} (${percent(active.done, active.total)}%)`
              : `${active.label}: không có checklist`)}
        </span>
      </div>

      <div className="flex">
        <div className="relative h-52 w-8 shrink-0 text-[11px] tabular-nums text-ink-3">
          {[max, max / 2, 0].map((value, index) => (
            <span key={value} className="absolute right-2 -translate-y-1/2" style={{ top: `${index * 50}%` }}>
              {value}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" onMouseLeave={() => setActive(null)}>
          {[0, 50, 100].map((top) => (
            <span
              key={top}
              aria-hidden
              className="absolute inset-x-0 h-px bg-line"
              style={{ top: `calc(${top / 100} * 13rem)` }}
            />
          ))}
          <div className="relative flex">
            {slots.map((slot) => (
              <button
                key={slot.key}
                id={`stats-bar-${slot.key}`}
                disabled={slot.total === 0}
                onClick={() => onOpen(slot)}
                onMouseEnter={() => setActive(slot)}
                onFocus={() => setActive(slot)}
                onBlur={() => setActive(null)}
                aria-label={`${slot.label}: xong ${slot.done}/${slot.total}`}
                className={`min-w-0 flex-1 ${active?.key === slot.key ? 'bg-tint/70' : ''}`}
              >
                <span className="flex h-52 flex-col items-center justify-end gap-[2px]">
                  {slot.total > slot.done && (
                    <span
                      className="w-[62%] max-w-6 rounded-t-[4px] bg-track"
                      style={{ height: `${((slot.total - slot.done) / max) * 100}%` }}
                    />
                  )}
                  {slot.done > 0 && (
                    <span
                      className={`w-[62%] max-w-6 bg-done ${slot.done === slot.total ? 'rounded-t-[4px]' : ''}`}
                      style={{ height: `${(slot.done / max) * 100}%` }}
                    />
                  )}
                </span>
                <span
                  className="block pt-1 text-[11px] leading-6 tabular-nums text-ink-2"
                >
                  {slot.tick}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function Key({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden className={`size-3 rounded-[2px] ${className}`} />
      {label}
    </span>
  )
}

function daySlots(month: string, days: DayProgress[]): Slot[] {
  const byDay = new Map(days.map((entry) => [entry.day, entry]))
  return daysOfMonth(month).map((day) => ({
    key: day,
    tick: String(dayNumber(day)),
    label: formatDayLong(day),
    done: byDay.get(day)?.done ?? 0,
    total: byDay.get(day)?.total ?? 0,
  }))
}

function monthSlots(year: string, days: DayProgress[]): Slot[] {
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`
    const inMonth = days.filter((entry) => monthOf(entry.day) === month)
    return {
      key: month,
      tick: `Th ${index + 1}`,
      label: formatMonth(month),
      done: inMonth.reduce((sum, entry) => sum + entry.done, 0),
      total: inMonth.reduce((sum, entry) => sum + entry.total, 0),
    }
  })
}
