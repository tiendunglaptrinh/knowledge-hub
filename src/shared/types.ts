/**
 * Data-transfer types crossing the IPC boundary.
 *
 * This file is the single source of truth for the shape of everything the UI
 * sees. It is imported by BOTH processes:
 *
 *   main process  -> services return these
 *   renderer      -> components consume these
 *
 * Constraints:
 *   - types only, no runtime code, no imports from `electron` or `node:*`
 *   - fields are camelCase; the SQLite columns they map to are snake_case and
 *     that translation happens in the repositories, nowhere else
 *   - dates are ISO-8601 UTC strings, never Date objects (IPC clones lose the
 *     prototype and Next's static export has no timezone context)
 *
 * See docs/05-ipc-contract.md.
 */

/** ISO-8601 timestamp in UTC, e.g. `2026-08-01T09:15:00.000Z`. */
export type IsoDateTime = string

// ---------------------------------------------------------------------------
// Note — something you write here, rather than a file you brought with you
// ---------------------------------------------------------------------------

/**
 * How text written inside the application is authored and displayed.
 *
 * `markdown` gets the two-section editor (source + review); `text` is a single
 * plain pane. Shared by notes and by composed documents, because it is the
 * same question in both places.
 */
export type TextFormat = 'markdown' | 'text'

/**
 * A note's format. Stored, not derived: unlike `AssetKind`, this is the user's
 * own choice about a body that has no filename to infer it from.
 */
export type NoteFormat = TextFormat

/**
 * What a note is for. Purely organisational: it drives the label and the
 * filter, never a rule. Dates do not live here — a thing with a date is a
 * `Deadline`.
 */
export type NoteKind = 'trick' | 'method' | 'workflow' | 'other'

export interface Note {
  id: string
  title: string
  kind: NoteKind
  format: NoteFormat
  /** Markdown source or plain text, exactly as typed. */
  content: string
  /** Pinned notes sort above everything else. */
  pinned: boolean
  /**
   * POSIX-style path of the note's mirror file, relative to the vault root.
   * Empty when the mirror has not been written yet — the file is best-effort,
   * so a note can exist without one.
   */
  relPath: string
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
}

/** A note without its body, plus the first lines of it for the list. */
export interface NoteSummary extends Omit<Note, 'content'> {
  /** Leading characters of `content`, for the list preview. */
  excerpt: string
}

// ---------------------------------------------------------------------------
// Deadline — something that happens, or is due, at a known time
// ---------------------------------------------------------------------------

/**
 * `exam`, `class` and `meeting` are *events*: once their time passes they are
 * over, whether or not anyone ticked them. `submit` and `other` are *due*:
 * past their time and not ticked means late. See `deadlineState`.
 */
export type DeadlineKind = 'exam' | 'class' | 'meeting' | 'submit' | 'other'

export interface Deadline {
  id: string
  title: string
  kind: DeadlineKind
  /** `YYYY-MM-DD` on the user's own calendar, like `Checklist.day`. */
  day: string
  /** `HH:MM`, or null when only the day is known. */
  time: string | null
  /** `HH:MM`, later than `time`. Null when there is no end worth recording. */
  endTime: string | null
  /** Room, address or meeting link. */
  place: string | null
  note: string | null
  /** Shared by the occurrences created together by a weekly repeat. */
  seriesId: string | null
  doneAt: IsoDateTime | null
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
}

// ---------------------------------------------------------------------------
// Checklist — a plan you commit to, and the tasks that make it up
// ---------------------------------------------------------------------------

/**
 * The two kinds of plan, which differ in what identifies them and in how a
 * task's priority is expressed.
 *
 * `daily`  — one plan per calendar day. It has no title (the day *is* the
 *            title) and its tasks are ranked *Cao* / *Thường*.
 * `module` — one plan per body of work, spanning weeks. It has a title, an
 *            optional description and deadline, and its tasks are ranked by
 *            the Eisenhower matrix instead.
 */
export type ChecklistKind = 'daily' | 'module'

/** Where a task is: `Cần hoàn thiện` → `Đang làm` → `Đã xong`. */
export type TaskStatus = 'todo' | 'doing' | 'done'

/**
 * Priority for a task inside a `daily` checklist.
 *
 * `high`   — do this before anything else today
 * `normal` — finish it some time today
 */
export type TaskPriority = 'high' | 'normal'

/**
 * Priority for a task inside a `module` checklist, as the four Eisenhower
 * quadrants. The names are the classic verbs rather than `urgent_important`,
 * because they say what to *do* with the task:
 *
 * `do`        urgent + important
 * `schedule`  important, not urgent
 * `delegate`  urgent, not important
 * `eliminate` neither
 */
export type EisenhowerQuadrant = 'do' | 'schedule' | 'delegate' | 'eliminate'

/**
 * How much of something is finished. Computed, never stored: a percentage in
 * a column would be one more thing that can disagree with the rows under it.
 *
 * `total` counts *leaf* tasks only — a big task that was broken down is
 * represented by its sub-tasks, so breaking one task into three does not make
 * the day look four tasks long.
 */
export interface Progress {
  total: number
  done: number
  /** 0–100, rounded. 100 only when `done === total` and `total > 0`. */
  percent: number
}

export interface Checklist {
  id: string
  kind: ChecklistKind
  /** `YYYY-MM-DD` in the user's own timezone for `daily`; null for `module`. */
  day: string | null
  /** Required for `module`, always null for `daily`. */
  title: string | null
  description: string | null
  /** Optional deadline for a `module` plan. Always null for `daily`. */
  dueAt: IsoDateTime | null
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
}

export interface ChecklistTask {
  id: string
  checklistId: string
  /** Null for a top-level task; set for a sub-task (break-down). One level. */
  parentId: string | null
  title: string
  description: string | null
  dueAt: IsoDateTime | null
  status: TaskStatus
  /** Set on top-level tasks of a `daily` checklist, null everywhere else. */
  priority: TaskPriority | null
  /** Set on top-level tasks of a `module` checklist, null everywhere else. */
  quadrant: EisenhowerQuadrant | null
  /** Position among siblings *of the same priority*; see `checklist:taskMove`. */
  sortOrder: number
  doneAt: IsoDateTime | null
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
}

/** A task with its break-down attached, in the order the UI must render it. */
export interface ChecklistTaskNode extends ChecklistTask {
  children: ChecklistTaskNode[]
  /** Own progress: 1/1 for a leaf, the sub-tasks' tally for a parent. */
  progress: Progress
  /** Set only by `checklist:linked`: the module plan this task belongs to. */
  module?: { id: string; title: string; dueAt: IsoDateTime | null }
}

export interface ChecklistSummary extends Checklist {
  progress: Progress
  /** Top-level tasks, so a card can say "3 việc lớn" without the tree. */
  taskCount: number
}

export interface ChecklistDetail extends Checklist {
  tasks: ChecklistTaskNode[]
  progress: Progress
}

/**
 * One day of the range in `ChecklistStats`, module tasks shown that day
 * included. Only days with something on them appear.
 */
export interface DayProgress {
  /** `YYYY-MM-DD`. */
  day: string
  total: number
  done: number
  percent: number
}

/**
 * The dashboard's numbers, computed in the main process so the renderer never
 * has to load every task of every checklist just to count them.
 */
export interface ChecklistStats {
  /** Inclusive range of days the `daily` half covers, `YYYY-MM-DD`. */
  from: string
  to: string
  daily: {
    checklistCount: number
    /** Plans in the range that reached 100%. */
    completedCount: number
    taskTotal: number
    taskDone: number
    percent: number
    days: DayProgress[]
  }
  /**
   * The `module` half is *not* limited to the range: a two-month plan is
   * relevant on every day of those two months, so filtering it by the week on
   * screen would make it vanish for no reason the user can see.
   */
  module: {
    checklistCount: number
    completedCount: number
    taskTotal: number
    taskDone: number
    percent: number
  }
}

// ---------------------------------------------------------------------------
// Updates — the application checking whether a newer version of itself exists
// ---------------------------------------------------------------------------

/**
 * Where the update flow currently is.
 *
 * `unsupported` is a first-class state, not an error: a development run, a
 * `--dir` copy and a portable build all have nothing an updater could write
 * over. Reporting that plainly is better than surfacing whatever
 * `electron-updater` throws when it cannot find `app-update.yml`.
 */
export type UpdateStatus =
  | 'idle'
  | 'unsupported'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'

/**
 * The whole update flow as one value.
 *
 * Pushed to the renderer on every transition rather than polled: a download
 * emits progress several times a second, and a UI that had to ask would either
 * miss frames or hammer the channel.
 */
export interface UpdateState {
  status: UpdateStatus
  /** The version running right now, from `package.json`. */
  currentVersion: string
  /** The version on the feed, once one is known. Null otherwise. */
  availableVersion: string | null
  /** 0–100 while downloading; null in every other state. */
  percent: number | null
  /** Release notes as published, when the feed carries them. */
  releaseNotes: string | null
  /**
   * Why the last attempt failed, as an `ErrorCode` — never a sentence. The
   * renderer looks the text up, exactly as it does for a failed IPC call.
   */
  error: string | null
  /** When the last successful check finished. Null if none has. */
  checkedAt: IsoDateTime | null
}

// ---------------------------------------------------------------------------
// Request payloads
// ---------------------------------------------------------------------------

export interface CreateNoteInput {
  title: string
  kind?: NoteKind
  format?: NoteFormat
  content?: string
}

/** Every field is optional and an omitted one is left alone. */
export interface UpdateNoteInput {
  id: string
  title?: string
  kind?: NoteKind
  content?: string
  pinned?: boolean
}

export interface NoteListInput {
  /** Restrict to one kind. Omitted means every kind. */
  kind?: NoteKind
  /** Free text over title and body, diacritic-insensitive. */
  query?: string
  limit?: number
}

export interface CreateDeadlineInput {
  title: string
  kind?: DeadlineKind
  day: string
  time?: string | null
  endTime?: string | null
  place?: string | null
  note?: string | null
  /**
   * `YYYY-MM-DD`. Creates one row per week from `day` up to and including this
   * date. Real rows rather than a rule, so one cancelled class can be deleted
   * or moved like anything else.
   */
  repeatUntil?: string | null
}

/** An omitted field is left alone; `null` clears a nullable one. */
export interface UpdateDeadlineInput {
  id: string
  title?: string
  kind?: DeadlineKind
  day?: string
  time?: string | null
  endTime?: string | null
  place?: string | null
  note?: string | null
  done?: boolean
}

export interface DeleteDeadlineInput {
  id: string
  /** Also removes every later occurrence of the same weekly series. */
  following?: boolean
}

/**
 * A task as it is described *before* it exists — by the create wizard, or by
 * "add a task to this plan". `children` is one level deep: the break-down of
 * a big task, not a general tree, because a plan for one day that needs three
 * levels of nesting is not a plan for one day.
 */
export interface NewChecklistTask {
  title: string
  description?: string
  /** ISO-8601. Optional everywhere — most tasks are due when the plan is. */
  dueAt?: string | null
  /** Defaults to `todo`. */
  status?: TaskStatus
  /** `daily` only; defaults to `normal`. Ignored by a `module` checklist. */
  priority?: TaskPriority
  /** `module` only; defaults to `schedule`. Ignored by a `daily` checklist. */
  quadrant?: EisenhowerQuadrant
  children?: NewChecklistTask[]
}

/**
 * Creating a plan and filling it are one operation, deliberately.
 *
 * A `daily` plan needs at least one task — it comes into being with the first
 * thing you write down for that day. A `module` plan may start empty: it has a
 * title, so it already says something. See `CHECKLIST_EMPTY`.
 */
export interface CreateChecklistInput {
  kind: ChecklistKind
  /** `YYYY-MM-DD`. Required for `daily`, rejected for `module`. */
  day?: string
  /** Required for `module`, rejected for `daily`. */
  title?: string
  description?: string
  /** `module` only. */
  dueAt?: string | null
  tasks: NewChecklistTask[]
}

/** Metadata only — tasks are edited through the `checklist:task*` channels. */
export interface UpdateChecklistInput {
  id: string
  title?: string
  description?: string | null
  dueAt?: string | null
}

export interface ChecklistListInput {
  kind?: ChecklistKind
  /** Inclusive `YYYY-MM-DD` bounds, applied to `day`. `daily` plans only. */
  from?: string
  to?: string
  limit?: number
}

export interface AddChecklistTaskInput extends NewChecklistTask {
  checklistId: string
  /** Null or omitted adds a top-level task; an id adds a sub-task under it. */
  parentId?: string | null
}

/**
 * Every field is optional and an omitted one is left alone; `null` clears a
 * nullable one. Same three-state reasoning as `UpdateNoteInput.dueAt`.
 */
export interface UpdateChecklistTaskInput {
  id: string
  title?: string
  description?: string | null
  dueAt?: string | null
  status?: TaskStatus
  priority?: TaskPriority
  quadrant?: EisenhowerQuadrant
}

/**
 * Drag-and-drop reordering.
 *
 * The task lands immediately before or after `targetId`. Both must be
 * siblings *and* carry the same priority — the matrix decides the order of the
 * groups, and the user decides the order inside one. Anything else is
 * `CHECKLIST_TASK_PRIORITY_MISMATCH`, not a silent no-op.
 */
export interface MoveChecklistTaskInput {
  id: string
  targetId: string
  position: 'before' | 'after'
}

/**
 * Brings the unfinished tasks of an older daily plan into `toDay`, creating
 * that day's plan if needed. The originals stay where they are: the old day's
 * numbers are history and must not improve because work was postponed.
 */
export interface CarryOverInput {
  fromId: string
  toDay: string
}

/** Inclusive `YYYY-MM-DD` bounds for the statistics screen's daily half. */
export interface ChecklistStatsInput {
  from: string
  to: string
}

// ---------------------------------------------------------------------------
// Vault info — shown in Settings so the user always knows where data lives
// ---------------------------------------------------------------------------

export interface VaultInfo {
  dataDir: string
  schemaVersion: number
  /**
   * Documents left by versions before 0.3, which could store uploaded files.
   * This version never touches them; Settings says where they are.
   */
  legacyFileCount: number
}
