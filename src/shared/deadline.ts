/**
 * Where a deadline stands relative to now.
 *
 * Shared because the rule is one rule: the list groups by it, the sidebar
 * counts by it, and a test in the main process asserts it.
 */

import type { Deadline, DeadlineKind } from './types'

/** Kinds that are simply over once their time has passed. */
const EVENT_KINDS: readonly DeadlineKind[] = ['exam', 'class', 'meeting']

export type DeadlineState = 'overdue' | 'today' | 'upcoming' | 'past'

/**
 * `today` / `now` are the caller's local `YYYY-MM-DD` and `HH:MM`. Both formats
 * sort as text, so no date arithmetic — and no timezone — is involved.
 */
export function deadlineState(
  item: Pick<Deadline, 'kind' | 'day' | 'time' | 'endTime' | 'doneAt'>,
  today: string,
  now: string,
): DeadlineState {
  if (item.doneAt !== null) return 'past'

  const ends = item.endTime ?? item.time
  const gone = item.day < today || (item.day === today && ends !== null && ends < now)
  if (gone) return EVENT_KINDS.includes(item.kind) ? 'past' : 'overdue'

  return item.day === today ? 'today' : 'upcoming'
}
