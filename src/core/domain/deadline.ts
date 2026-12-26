/**
 * Pure deadline rules: the closed set, and what counts as a time or a repeat.
 * No storage, no Electron — the same constraint as the rest of `src/core`.
 */

import type { DeadlineKind } from '../../shared/types'

/** Mirrors the `CHECK` constraint in migration 5; kept in step by hand. */
export const DEADLINE_KINDS: readonly DeadlineKind[] = [
  'exam',
  'class',
  'meeting',
  'submit',
  'other',
]

export const DEADLINE_TITLE_MAX = 200
export const DEADLINE_PLACE_MAX = 300
export const DEADLINE_NOTE_MAX = 2000

/** A year of weekly classes. Longer than that is a mistyped year. */
export const MAX_OCCURRENCES = 53

export function isDeadlineKind(value: unknown): value is DeadlineKind {
  return typeof value === 'string' && (DEADLINE_KINDS as readonly string[]).includes(value)
}

/** `07:30`, 24-hour, zero-padded — the format `<input type="time">` produces. */
export function isTimeString(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

/**
 * `first`, then every seventh day up to and including `until`. Computed in UTC,
 * where every day is 24 hours, so a clock change cannot skip or repeat one.
 */
export function weeklyDays(first: string, until: string): string[] {
  const days: string[] = []
  const cursor = new Date(`${first}T00:00:00Z`)
  for (let day = first; day <= until && days.length <= MAX_OCCURRENCES; ) {
    days.push(day)
    cursor.setUTCDate(cursor.getUTCDate() + 7)
    day = cursor.toISOString().slice(0, 10)
  }
  return days
}
