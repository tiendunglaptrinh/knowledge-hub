/**
 * Deadlines — exams, classes, meetings, things to hand in.
 *
 * Dates are calendar days and wall-clock times, never instants; see the
 * comment on migration 5. Whether one is late is *not* stored: it depends on
 * the clock, so it is derived where it is shown (`shared/deadline.ts`).
 */

import type { DeadlineRepository, UnitOfWork } from '../../core/ports/repositories'
import type {
  CreateDeadlineInput,
  Deadline,
  DeadlineKind,
  DeleteDeadlineInput,
  UpdateDeadlineInput,
} from '../../shared/types'
import { AppError, ErrorCode } from '../../shared/errors'
import { newId, nowIso } from '../../core/domain/ids'
import { isDayString } from '../../core/domain/checklist'
import {
  DEADLINE_NOTE_MAX,
  DEADLINE_PLACE_MAX,
  DEADLINE_TITLE_MAX,
  MAX_OCCURRENCES,
  isDeadlineKind,
  isTimeString,
  weeklyDays,
} from '../../core/domain/deadline'

export class DeadlineService {
  constructor(
    private readonly deadlines: DeadlineRepository,
    private readonly uow: UnitOfWork,
  ) {}

  list(): Deadline[] {
    return this.deadlines.list()
  }

  require(id: string): Deadline {
    const found = this.deadlines.findById(id)
    if (!found) {
      throw new AppError(ErrorCode.DEADLINE_NOT_FOUND, `no deadline with id ${id}`, { id })
    }
    return found
  }

  /** One row, or one per week. All of them or none. */
  create(input: CreateDeadlineInput): Deadline[] {
    const at = nowIso()
    const first = requireDay(input.day)
    const days = input.repeatUntil ? requireRepeat(first, input.repeatUntil) : [first]
    const seriesId = days.length > 1 ? newId() : null

    const base = {
      title: requireTitle(input.title),
      kind: requireKind(input.kind ?? 'other'),
      ...requireTimes(input.time ?? null, input.endTime ?? null),
      place: optionalText(input.place, DEADLINE_PLACE_MAX),
      note: optionalText(input.note, DEADLINE_NOTE_MAX),
      seriesId,
      doneAt: null,
      createdAt: at,
      updatedAt: at,
    }

    const created: Deadline[] = days.map((day) => ({ id: newId(), day, ...base }))
    this.uow.run(() => created.forEach((deadline) => this.deadlines.insert(deadline)))
    return created
  }

  update(input: UpdateDeadlineInput): Deadline {
    const current = this.require(input.id)
    const at = nowIso()

    const next: Deadline = {
      ...current,
      title: input.title === undefined ? current.title : requireTitle(input.title),
      kind: input.kind === undefined ? current.kind : requireKind(input.kind),
      day: input.day === undefined ? current.day : requireDay(input.day),
      ...requireTimes(
        input.time === undefined ? current.time : input.time,
        input.endTime === undefined ? current.endTime : input.endTime,
      ),
      place:
        input.place === undefined ? current.place : optionalText(input.place, DEADLINE_PLACE_MAX),
      note: input.note === undefined ? current.note : optionalText(input.note, DEADLINE_NOTE_MAX),
      doneAt:
        input.done === undefined ? current.doneAt : input.done ? (current.doneAt ?? at) : null,
      updatedAt: at,
    }

    this.uow.run(() => this.deadlines.update(next))
    return next
  }

  delete(input: DeleteDeadlineInput): { deleted: number } {
    const current = this.require(input.id)

    return this.uow.run(() => {
      if (input.following && current.seriesId !== null) {
        return { deleted: this.deadlines.deleteSeriesFrom(current.seriesId, current.day) }
      }
      this.deadlines.delete(current.id)
      return { deleted: 1 }
    })
  }
}

function requireTitle(raw: string): string {
  const title = (raw ?? '').trim().replace(/\s+/g, ' ')
  if (title.length === 0) {
    throw new AppError(ErrorCode.DEADLINE_TITLE_REQUIRED, 'deadline title is empty')
  }
  if (title.length > DEADLINE_TITLE_MAX) {
    throw new AppError(ErrorCode.DEADLINE_TITLE_TOO_LONG, 'deadline title is too long', {
      max: DEADLINE_TITLE_MAX,
      actual: title.length,
    })
  }
  return title
}

function requireKind(value: string): DeadlineKind {
  if (!isDeadlineKind(value)) {
    throw new AppError(ErrorCode.VALIDATION_FAILED, `unknown deadline kind: ${value}`)
  }
  return value
}

function requireDay(raw: string): string {
  if (!isDayString(raw)) {
    throw new AppError(ErrorCode.DEADLINE_DAY_INVALID, `not a calendar day: ${raw}`)
  }
  return raw
}

function requireTimes(
  rawTime: string | null,
  rawEnd: string | null,
): { time: string | null; endTime: string | null } {
  const time = rawTime || null
  // An end without a start says nothing, so clearing the start clears both.
  const endTime = time === null ? null : rawEnd || null

  if (time !== null && !isTimeString(time)) {
    throw new AppError(ErrorCode.DEADLINE_TIME_INVALID, `not a time: ${time}`)
  }
  if (endTime !== null && (!isTimeString(endTime) || endTime <= time!)) {
    throw new AppError(ErrorCode.DEADLINE_TIME_INVALID, `unusable end time: ${endTime}`)
  }
  return { time, endTime }
}

function requireRepeat(first: string, until: string): string[] {
  const days = isDayString(until) ? weeklyDays(first, until) : []
  if (days.length === 0 || days.length > MAX_OCCURRENCES) {
    throw new AppError(ErrorCode.DEADLINE_REPEAT_INVALID, `cannot repeat until ${until}`)
  }
  return days
}

function optionalText(raw: string | null | undefined, max: number): string | null {
  const text = (raw ?? '').trim()
  return text.length === 0 ? null : text.slice(0, max)
}
