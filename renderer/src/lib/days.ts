/**
 * Calendar arithmetic and wording. Pure, no React, no bridge.
 *
 * A day is a `YYYY-MM-DD` string on the user's own calendar. It is never
 * derived through `toISOString()`, which converts to UTC first and would file
 * a morning in Hà Nội under the day before.
 */

const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
const WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

/** Monday first, the way a week is read here. */
export const WEEK_HEADER = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

const pad = (n: number) => String(n).padStart(2, '0')

export function dayOf(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function timeOf(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function dateOfDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year ?? 1970, (month ?? 1) - 1, date ?? 1)
}

/** Through the calendar, not by adding milliseconds: not every day has 24 hours. */
export function addDays(day: string, count: number): string {
  const date = dateOfDay(day)
  return dayOf(new Date(date.getFullYear(), date.getMonth(), date.getDate() + count))
}

export function daysBetween(from: string, to: string): number {
  return Math.round((dateOfDay(to).getTime() - dateOfDay(from).getTime()) / 86_400_000)
}

export function weekOf(day: string): string[] {
  const monday = addDays(day, -((dateOfDay(day).getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** `YYYY-MM` helpers. */
export const monthOf = (day: string) => day.slice(0, 7)

export function addMonths(month: string, count: number): string {
  const date = dateOfDay(`${month}-01`)
  return monthOf(dayOf(new Date(date.getFullYear(), date.getMonth() + count, 1)))
}

export function daysOfMonth(month: string): string[] {
  const days: string[] = []
  for (let day = `${month}-01`; monthOf(day) === month; day = addDays(day, 1)) days.push(day)
  return days
}

/** Whole weeks covering a month, for a calendar grid. */
export function monthGrid(month: string): string[] {
  const days = daysOfMonth(month)
  const grid: string[] = []
  const last = weekOf(days[days.length - 1]!)[6]!
  for (let day = weekOf(days[0]!)[0]!; day <= last; day = addDays(day, 1)) grid.push(day)
  return grid
}

export const isSunday = (day: string) => dateOfDay(day).getDay() === 0
export const weekday = (day: string) => WEEKDAYS[dateOfDay(day).getDay()]!
export const weekdayShort = (day: string) => WEEKDAYS_SHORT[dateOfDay(day).getDay()]!
export const dayNumber = (day: string) => dateOfDay(day).getDate()
export const monthNumber = (day: string) => Number(day.slice(5, 7))

/** `26/12`. */
export const formatDay = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`

/** `Thứ Bảy, 26/12/2026`. */
export const formatDayLong = (day: string) =>
  `${weekday(day)}, ${formatDay(day)}/${day.slice(0, 4)}`

export const formatMonth = (month: string) =>
  `Tháng ${Number(month.slice(5, 7))}/${month.slice(0, 4)}`

/** The distance to a day, which is what a deadline is read for. */
export function relativeDay(day: string, today: string): string {
  const days = daysBetween(today, day)
  if (days === 0) return 'Hôm nay'
  if (days === 1) return 'Ngày mai'
  if (days === -1) return 'Hôm qua'
  return days > 0 ? `Còn ${days} ngày` : `${-days} ngày trước`
}

// ---------------------------------------------------------------------------
// Instants — task due dates are stored as ISO-8601 UTC
// ---------------------------------------------------------------------------

export interface DueStatus {
  late: boolean
  label: string
}

export function describeDue(iso: string, today: string): DueStatus {
  const due = new Date(iso)
  const day = dayOf(due)
  const time = timeOf(due)
  // 23:59 is what "some time that day" is stored as; showing it is noise.
  const at = time === '23:59' ? '' : ` ${time}`
  const days = daysBetween(today, day)

  if (due.getTime() < Date.now()) {
    return { late: true, label: days === 0 ? `Trễ, hạn${at}` : `Trễ ${-days} ngày` }
  }
  if (days <= 1) return { late: false, label: `${relativeDay(day, today)}${at}` }
  return { late: false, label: `Hạn ${formatDay(day)}${at}` }
}

/** ISO -> the local value an `<input type="datetime-local">` expects. */
export function toDateTimeLocal(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  return `${dayOf(date)}T${timeOf(date)}`
}

/** The reverse; a timezone-naive value is read as local time, as meant. */
export function fromDateTimeLocal(value: string): string | null {
  if (value.length === 0) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export function formatRelativeTime(iso: string): string {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 60) return 'vừa xong'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} phút trước`
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} giờ trước`
  const day = dayOf(new Date(iso))
  return `${formatDay(day)}/${day.slice(0, 4)}`
}
