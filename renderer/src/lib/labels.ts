/**
 * Vietnamese names for the closed sets in `src/shared/types.ts`.
 *
 * Typed as `Record<Union, …>`, so adding a value there and forgetting to name
 * it here is a compile error rather than a blank label.
 */

import type { DeadlineKind, EisenhowerQuadrant, NoteKind, TaskStatus } from '@shared/types'

export const DEADLINE_KIND: Record<DeadlineKind, string> = {
  submit: 'Nộp bài',
  exam: 'Thi',
  class: 'Học',
  meeting: 'Họp',
  other: 'Khác',
}
export const DEADLINE_KINDS = Object.keys(DEADLINE_KIND) as DeadlineKind[]

/** The status column of the list. */
export const STATUS: Record<TaskStatus, string> = { todo: 'Cần làm', doing: 'Đang làm', done: 'Xong' }
export const STATUSES = Object.keys(STATUS) as TaskStatus[]

/** The two sides of a board, where `doing` counts as still to do. */
export type Side = 'todo' | 'done'
export const SIDE: Record<Side, string> = { todo: 'Việc cần làm', done: 'Xong' }
export const sideOf = (status: TaskStatus): Side => (status === 'done' ? 'done' : 'todo')

export const NOTE_KIND: Record<NoteKind, string> = {
  trick: 'Trick',
  method: 'Hướng làm bài',
  workflow: 'Cách làm việc',
  other: 'Khác',
}
export const NOTE_KINDS = Object.keys(NOTE_KIND) as NoteKind[]

export const QUADRANT: Record<EisenhowerQuadrant, { label: string; hint: string }> = {
  do: { label: 'Làm ngay', hint: 'Gấp và quan trọng' },
  schedule: { label: 'Lên lịch', hint: 'Quan trọng, chưa gấp' },
  delegate: { label: 'Nhờ người khác', hint: 'Gấp, ít quan trọng' },
  eliminate: { label: 'Để sau cùng', hint: 'Không gấp, ít quan trọng' },
}
export const QUADRANTS = Object.keys(QUADRANT) as EisenhowerQuadrant[]
