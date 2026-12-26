/**
 * Row shapes and row -> DTO mapping.
 *
 * SQLite columns are snake_case, DTO fields are camelCase. That translation
 * happens here and only here, so a column rename never leaks past the storage
 * layer. See docs/03-architecture.md#layer-rules.
 */

import type {
  Checklist,
  ChecklistTask,
  Deadline,
  Note,
  NoteFormat,
  NoteSummary,
} from '../../shared/types'
import { isDeadlineKind } from '../../core/domain/deadline'
import { isNoteKind } from '../../core/domain/note'
import {
  isEisenhowerQuadrant,
  isTaskPriority,
  isTaskStatus,
} from '../../core/domain/checklist'

/*
 * CHECK constraints already guarantee the closed sets below, but the columns
 * are TEXT: a row written by a future version — or by `sqlite3` on the command
 * line — would otherwise be typed as valid by assertion alone.
 */

export interface NoteRow {
  id: string
  title: string
  kind: string
  format: string
  content: string
  pinned: number
  rel_path: string
  created_at: string
  updated_at: string
}

/** `content` is replaced by a truncation; see `NOTE_SUMMARY_SELECT`. */
export interface NoteSummaryRow extends Omit<NoteRow, 'content'> {
  excerpt: string
}

function toNoteFormat(raw: string): NoteFormat {
  return raw === 'text' ? 'text' : 'markdown'
}

export function toNote(row: NoteRow): Note {
  return {
    id: row.id,
    title: row.title,
    kind: isNoteKind(row.kind) ? row.kind : 'other',
    format: toNoteFormat(row.format),
    content: row.content,
    pinned: row.pinned !== 0,
    relPath: row.rel_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function toNoteSummary(row: NoteSummaryRow): NoteSummary {
  const { content: _content, ...note } = toNote({ ...row, content: '' })
  return { ...note, excerpt: row.excerpt }
}

export interface DeadlineRow {
  id: string
  title: string
  kind: string
  day: string
  time: string | null
  end_time: string | null
  place: string | null
  note: string | null
  series_id: string | null
  done_at: string | null
  created_at: string
  updated_at: string
}

export function toDeadline(row: DeadlineRow): Deadline {
  return {
    id: row.id,
    title: row.title,
    kind: isDeadlineKind(row.kind) ? row.kind : 'other',
    day: row.day,
    time: row.time,
    endTime: row.end_time,
    place: row.place,
    note: row.note,
    seriesId: row.series_id,
    doneAt: row.done_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// ---------------------------------------------------------------------------
// Checklist
// ---------------------------------------------------------------------------

export interface ChecklistRow {
  id: string
  kind: string
  day: string | null
  title: string | null
  description: string | null
  due_at: string | null
  created_at: string
  updated_at: string
}

export interface ChecklistTaskRow {
  id: string
  checklist_id: string
  parent_id: string | null
  title: string
  description: string | null
  due_at: string | null
  status: string
  priority: string | null
  quadrant: string | null
  sort_order: number
  done_at: string | null
  created_at: string
  updated_at: string
}

export function toChecklist(row: ChecklistRow): Checklist {
  return {
    id: row.id,
    kind: row.kind === 'module' ? 'module' : 'daily',
    day: row.day,
    title: row.title,
    description: row.description,
    dueAt: row.due_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function toChecklistTask(row: ChecklistTaskRow): ChecklistTask {
  return {
    id: row.id,
    checklistId: row.checklist_id,
    parentId: row.parent_id,
    title: row.title,
    description: row.description,
    dueAt: row.due_at,
    status: isTaskStatus(row.status) ? row.status : 'todo',
    priority: isTaskPriority(row.priority) ? row.priority : null,
    quadrant: isEisenhowerQuadrant(row.quadrant) ? row.quadrant : null,
    sortOrder: row.sort_order,
    doneAt: row.done_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}
