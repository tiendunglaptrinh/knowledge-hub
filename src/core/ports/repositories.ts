/**
 * Storage ports.
 *
 * These interfaces are the seam between the application services and whatever
 * actually persists data. Services depend on the interface; `src/storage`
 * provides the SQLite + filesystem implementation. Nothing in `src/core` may
 * import `better-sqlite3`, `electron` or `node:fs` — if that rule ever needs
 * breaking, the abstraction is wrong.
 *
 * Everything here is synchronous. better-sqlite3 is a synchronous binding, and
 * pretending otherwise would add promises that never yield. Filesystem work is
 * the exception and lives on `NoteStore`, which is async.
 *
 * See docs/03-architecture.md#layer-rules.
 */

import type {
  Checklist,
  ChecklistKind,
  ChecklistTask,
  Deadline,
  Note,
  NoteKind,
  NoteSummary,
} from '../../shared/types'

// ---------------------------------------------------------------------------

/**
 * Runs several repository calls as one atomic unit.
 *
 * Synchronous on purpose: SQLite transactions are, and an `await` inside one
 * would hold the write lock across an arbitrary amount of unrelated work. Any
 * async step — writing a note's file — happens either side of the
 * unit, never within it. See docs/03-architecture.md#transactions.
 */
export interface UnitOfWork {
  run<T>(work: () => T): T
}

// ---------------------------------------------------------------------------

export interface DeadlineRepository {
  /** Ascending by day, then time; an untimed entry sorts before a timed one. */
  list(): Deadline[]
  findById(id: string): Deadline | null
  insert(deadline: Deadline): void
  update(deadline: Deadline): void
  delete(id: string): void
  /** Removes the series' occurrences on or after `day`. Returns how many. */
  deleteSeriesFrom(seriesId: string, day: string): number
}

// ---------------------------------------------------------------------------

export interface NoteRepository {
  /** Pinned first, then most recently edited. */
  list(kind: NoteKind | undefined, query: string | undefined, limit: number): NoteSummary[]
  findById(id: string): Note | null
  insert(note: Note): void
  update(note: Note): void
  delete(id: string): void
  count(): number
  /** Records where the mirror file landed, once it has been written. */
  setRelPath(id: string, relPath: string): void
  /** Replaces the note's row in the search index. */
  reindex(noteId: string, title: string, content: string): void
  removeFromIndex(noteId: string): void
}

// ---------------------------------------------------------------------------

/**
 * Checklists and their tasks, in one port.
 *
 * They are not separable: a task has no meaning outside the plan it belongs
 * to, every write to one is made in the same transaction as a write to the
 * other, and splitting them would mean two ports that may only ever be used
 * together.
 *
 * Ordering is deliberately *not* done here. Unlike notes, whose order is one
 * `ORDER BY` no JavaScript could reproduce cheaply, a plan's order depends on
 * the priority *rank* — a mapping that lives in `src/core/domain/checklist.ts`
 * and would have to be re-spelled as a `CASE` expression to happen in SQL.
 * Rows come back grouped by parent and the service sorts them.
 */
export interface ChecklistRepository {
  /** `from`/`to` are inclusive `YYYY-MM-DD` bounds on `day`. */
  list(
    kind: ChecklistKind | undefined,
    from: string | undefined,
    to: string | undefined,
    limit: number,
  ): Checklist[]
  findById(id: string): Checklist | null
  findByDay(day: string): Checklist | null
  insert(checklist: Checklist): void
  update(checklist: Checklist): void
  delete(id: string): void
  count(): number

  tasksFor(checklistId: string): ChecklistTask[]
  /** Every task of several plans at once, for the dashboard's tallies. */
  tasksForMany(checklistIds: readonly string[]): ChecklistTask[]
  findTaskById(id: string): ChecklistTask | null
  insertTask(task: ChecklistTask): void
  updateTask(task: ChecklistTask): void
  deleteTask(id: string): void
  countTasks(checklistId: string): number
  /** One past the highest `sort_order` among a task's siblings. */
  nextSortOrder(checklistId: string, parentId: string | null): number
}

// ---------------------------------------------------------------------------

/**
 * One Markdown or text file per note, with the metadata in YAML front matter,
 * so notes stay readable without this application. The mirror is best-effort
 * and written after the transaction commits. See docs/06-storage-layout.md.
 */
export interface NoteStore {
  readonly notesDir: string

  /**
   * Writes the note's file and removes the one it replaces — the name carries
   * the title and the extension carries the format, so both move when the user
   * edits them. Returns the vault-relative path actually used, which may carry
   * a `-2` suffix if the slugged name was taken.
   */
  write(input: {
    noteId: string
    noteCreatedAt: string
    filename: string
    contents: string
    previousRelPath?: string
  }): Promise<string>

  /** Removes the note's file. Safe when there is none. */
  remove(noteId: string, noteCreatedAt: string, relPath?: string): Promise<void>
}

