'use client'

/**
 * Application state: one reducer, one provider.
 *
 *   component -> action -> bridge (IPC) -> state -> component
 *
 * Components never call the bridge directly, which is what lets "after a
 * change, reload what it affects" be decided here rather than at every call
 * site. Actions read the current state through a ref, so a slow response is
 * merged into what is on screen now, not into what was there when it was sent.
 */

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react'

import type {
  AddChecklistTaskInput,
  ChecklistDetail,
  ChecklistStats,
  ChecklistSummary,
  ChecklistTaskNode,
  CreateDeadlineInput,
  DayProgress,
  Deadline,
  MoveChecklistTaskInput,
  NewChecklistTask,
  Note,
  NoteKind,
  NoteSummary,
  UpdateChecklistInput,
  UpdateChecklistTaskInput,
  UpdateDeadlineInput,
  UpdateNoteInput,
  UpdateState,
  VaultInfo,
} from '@shared/types'
import { bridge, codeOf, getBridge, unwrap } from './bridge'
import { addDays, dayOf, daysOfMonth, monthOf, timeOf, weekOf } from './days'
import { messageFor } from './messages'

export type View = 'deadlines' | 'checklists' | 'notes' | 'stats' | 'settings'

/** `month` is `YYYY-MM` for the daily chart, `YYYY` for the monthly one. */
export interface StatsPeriod {
  by: 'day' | 'month'
  period: string
}

interface State {
  status: 'booting' | 'ready' | 'no-bridge'
  view: View
  /** Local calendar day and clock, refreshed twice a minute. */
  today: string
  now: string
  error: string | null

  deadlines: Deadline[]

  checklistTab: 'day' | 'module'
  /** The day on screen, its week's tallies, and its plan if it has one. */
  day: string
  week: DayProgress[]
  plan: ChecklistDetail | null
  /** Module tasks that belong on the day on screen. The rows are the module's own. */
  linked: ChecklistTaskNode[]
  /** The most recent earlier plan with work left in it; only while on today. */
  leftover: ChecklistDetail | null
  modules: ChecklistSummary[]
  module: ChecklistDetail | null

  notes: NoteSummary[]
  noteKind: NoteKind | null
  noteQuery: string
  note: Note | null

  statsPeriod: StatsPeriod
  stats: ChecklistStats | null

  vaultInfo: VaultInfo | null
  update: UpdateState | null
}

function initialState(): State {
  // Placeholder day: the static export renders this at build time, and the real
  // clock is read on mount. Nothing shows it, because `status` is `booting`.
  return {
    status: 'booting',
    view: 'checklists',
    today: '2026-01-01',
    now: '00:00',
    error: null,
    deadlines: [],
    checklistTab: 'day',
    day: '2026-01-01',
    week: [],
    plan: null,
    linked: [],
    leftover: null,
    modules: [],
    module: null,
    notes: [],
    noteKind: null,
    noteQuery: '',
    note: null,
    statsPeriod: { by: 'day', period: '2026-01' },
    stats: null,
    vaultInfo: null,
    update: null,
  }
}

export interface Actions {
  show(view: View): void
  dismissError(): void

  createDeadline(input: CreateDeadlineInput): Promise<boolean>
  updateDeadline(input: UpdateDeadlineInput): Promise<boolean>
  deleteDeadline(id: string, following: boolean): Promise<boolean>

  showDay(day: string): void
  showModules(): void
  /** Adds to the day on screen, creating its plan with the first task. */
  addDayTasks(tasks: NewChecklistTask[]): Promise<boolean>
  carryOver(): Promise<boolean>

  openModule(id: string): Promise<boolean>
  closeModule(): void
  createModule(title: string, dueAt: string | null): Promise<boolean>
  updateModule(input: UpdateChecklistInput): Promise<boolean>
  deleteModule(id: string): Promise<boolean>

  addTask(input: AddChecklistTaskInput): Promise<boolean>
  updateTask(input: UpdateChecklistTaskInput): Promise<boolean>
  deleteTask(id: string): Promise<boolean>
  /** `regroup` changes the task's priority first, for a drop into another group. */
  moveTask(
    move: MoveChecklistTaskInput,
    regroup?: Pick<UpdateChecklistTaskInput, 'priority' | 'quadrant'>,
  ): Promise<boolean>

  filterNotes(kind: NoteKind | null): void
  searchNotes(query: string): void
  openNote(id: string): Promise<boolean>
  createNote(): Promise<boolean>
  saveNote(input: UpdateNoteInput): Promise<boolean>
  deleteNote(id: string): Promise<boolean>

  showStats(period: StatsPeriod): void

  openVaultFolder(): Promise<boolean>
  checkForUpdate(): Promise<boolean>
  downloadUpdate(): Promise<boolean>
  installUpdate(): Promise<boolean>
}

export type Store = State & Actions

const StoreContext = createContext<Store | null>(null)

/** Tasks of `source` that `target` does not already list. */
export function pendingFrom(source: ChecklistDetail, target: ChecklistDetail | null) {
  const present = new Set((target?.tasks ?? []).map((task) => task.title.toLowerCase()))
  return source.tasks.filter(
    (task) => task.status !== 'done' && !present.has(task.title.toLowerCase()),
  )
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, patch] = useReducer(
    (current: State, change: Partial<State>): State => ({ ...current, ...change }),
    undefined,
    initialState,
  )
  const latest = useRef(state)
  latest.current = state

  const actions = useMemo<Actions>(() => {
    const get = () => latest.current

    async function guard(work: () => Promise<void>): Promise<boolean> {
      try {
        await work()
        if (get().error !== null) patch({ error: null })
        return true
      } catch (error) {
        patch({ error: messageFor(codeOf(error)) })
        return false
      }
    }

    /**
     * Stamps each load of one kind; a response overtaken by a newer request is
     * dropped, so clicking quickly through days cannot end on the wrong one.
     */
    const tokens: Record<string, number> = {}
    function claim(kind: string): () => boolean {
      const token = (tokens[kind] = (tokens[kind] ?? 0) + 1)
      return () => tokens[kind] === token
    }

    // ------------------------------------------------------------- loading

    const loadDeadlines = async () =>
      patch({ deadlines: unwrap(await bridge().deadline.list()) })

    async function loadWeek(day: string) {
      const week = weekOf(day)
      const current = claim('week')
      const found = unwrap(
        await bridge().checklist.stats({ from: week[0]!, to: week[6]! }),
      )
      if (current()) patch({ week: found.daily.days })
    }

    async function loadLeftover(today: string): Promise<ChecklistDetail | null> {
      const [last] = unwrap(
        await bridge().checklist.list({
          kind: 'daily',
          from: addDays(today, -60),
          to: addDays(today, -1),
          limit: 1,
        }),
      )
      if (!last || last.progress.done === last.progress.total) return null
      return unwrap(await bridge().checklist.get(last.id))
    }

    async function loadDay(day: string) {
      const current = claim('day')
      const [plan, linked, leftover] = await Promise.all([
        bridge().checklist.getByDay(day),
        bridge().checklist.linked(day),
        day === get().today ? loadLeftover(day) : null,
        loadWeek(day),
      ])
      if (current()) patch({ day, plan: unwrap(plan), linked: unwrap(linked), leftover })
    }

    async function loadLinked() {
      const { day } = get()
      const current = claim('linked')
      const linked = unwrap(await bridge().checklist.linked(day))
      if (current() && get().day === day) patch({ linked })
    }

    const loadModules = async () =>
      patch({ modules: unwrap(await bridge().checklist.list({ kind: 'module', limit: 500 })) })

    async function loadNotes() {
      const { noteKind, noteQuery } = get()
      const current = claim('notes')
      const notes = unwrap(
        await bridge().note.list({
          limit: 500,
          ...(noteKind ? { kind: noteKind } : {}),
          ...(noteQuery.trim() ? { query: noteQuery } : {}),
        }),
      )
      if (current()) patch({ notes })
    }

    async function loadStats(statsPeriod: StatsPeriod) {
      const { by, period } = statsPeriod
      const days = by === 'day' ? daysOfMonth(period) : null
      const current = claim('stats')
      const [stats] = await Promise.all([
        bridge().checklist.stats({
          from: days ? days[0]! : `${period}-01-01`,
          to: days ? days[days.length - 1]! : `${period}-12-31`,
        }),
        loadModules(),
      ])
      if (current()) patch({ statsPeriod, stats: unwrap(stats) })
    }

    /** Puts a changed plan where it is shown and refreshes the tallies around it. */
    async function applyPlan(changed: ChecklistDetail) {
      if (changed.kind === 'module') {
        if (get().module?.id === changed.id) patch({ module: changed })
        await Promise.all([loadModules(), loadLinked(), loadWeek(get().day)])
      } else {
        if (get().day === changed.day) patch({ plan: changed })
        await loadWeek(get().day)
      }
    }

    /**
     * Note writes run one at a time. Each also renames a file on disk, and two
     * overlapping autosaves could leave the older text in the newer file.
     */
    let noteWrites: Promise<unknown> = Promise.resolve()
    function queued<T>(work: () => Promise<T>): Promise<T> {
      const run = noteWrites.then(work, work)
      noteWrites = run.catch(() => undefined)
      return run
    }

    return {
      show: (view) => {
        patch({ view, error: null })
        void guard(async () => {
          if (view === 'deadlines') await loadDeadlines()
          if (view === 'checklists') {
            await Promise.all([loadDay(get().day), loadModules(), loadDeadlines()])
          }
          if (view === 'notes') await loadNotes()
          if (view === 'stats') await loadStats(get().statsPeriod)
          if (view === 'settings') patch({ vaultInfo: unwrap(await bridge().vault.info()) })
        })
      },
      dismissError: () => patch({ error: null }),

      // --------------------------------------------------------- deadlines

      createDeadline: (input) =>
        guard(async () => {
          unwrap(await bridge().deadline.create(input))
          await loadDeadlines()
        }),
      updateDeadline: (input) =>
        guard(async () => {
          unwrap(await bridge().deadline.update(input))
          await loadDeadlines()
        }),
      deleteDeadline: (id, following) =>
        guard(async () => {
          unwrap(await bridge().deadline.remove({ id, following }))
          await loadDeadlines()
        }),

      // ------------------------------------------------------ daily checklist

      showDay: (day) => {
        patch({ view: 'checklists', checklistTab: 'day' })
        void guard(() => loadDay(day))
      },
      showModules: () => {
        patch({ checklistTab: 'module', module: null })
        void guard(loadModules)
      },

      addDayTasks: (tasks) =>
        guard(async () => {
          const { day } = get()
          const api = bridge().checklist
          // Asked again rather than read from state: two quick Enters on an
          // empty day must not both try to create it.
          let plan = unwrap(await api.getByDay(day))
          for (const task of tasks) {
            plan = unwrap(
              plan
                ? await api.addTask({ checklistId: plan.id, ...task })
                : await api.create({ kind: 'daily', day, tasks: [task] }),
            )
          }
          if (plan) await applyPlan(plan)
        }),

      carryOver: () =>
        guard(async () => {
          const { leftover, today } = get()
          if (!leftover) return
          await applyPlan(
            unwrap(await bridge().checklist.carryOver({ fromId: leftover.id, toDay: today })),
          )
        }),

      // ------------------------------------------------------------- modules

      openModule: (id) =>
        guard(async () => patch({ module: unwrap(await bridge().checklist.get(id)) })),
      closeModule: () => patch({ module: null }),
      createModule: (title, dueAt) =>
        guard(async () => {
          const created = unwrap(
            await bridge().checklist.create({ kind: 'module', title, dueAt, tasks: [] }),
          )
          patch({ module: created })
          await loadModules()
        }),
      updateModule: (input) =>
        guard(async () => applyPlan(unwrap(await bridge().checklist.update(input)))),
      deleteModule: (id) =>
        guard(async () => {
          unwrap(await bridge().checklist.remove(id))
          patch({ module: null })
          await loadModules()
        }),

      // --------------------------------------------------------------- tasks

      addTask: (input) =>
        guard(async () => applyPlan(unwrap(await bridge().checklist.addTask(input)))),
      updateTask: (input) =>
        guard(async () => applyPlan(unwrap(await bridge().checklist.updateTask(input)))),
      deleteTask: (id) =>
        guard(async () => {
          const changed = unwrap(await bridge().checklist.removeTask(id))
          // `null`: that was the day's last task, so the day has no plan now.
          if (changed) await applyPlan(changed)
          else await loadDay(get().day)
        }),
      moveTask: (move, regroup) =>
        guard(async () => {
          const api = bridge().checklist
          if (regroup) unwrap(await api.updateTask({ id: move.id, ...regroup }))
          await applyPlan(unwrap(await api.moveTask(move)))
        }),

      // --------------------------------------------------------------- notes

      filterNotes: (noteKind) => {
        patch({ noteKind })
        latest.current = { ...get(), noteKind }
        void guard(loadNotes)
      },
      searchNotes: (noteQuery) => {
        patch({ noteQuery })
        latest.current = { ...get(), noteQuery }
        void guard(loadNotes)
      },
      openNote: (id) =>
        guard(async () => {
          // After pending saves, so reopening a note never shows older text.
          const note = await queued(async () => unwrap(await bridge().note.get(id)))
          patch({ note })
        }),
      createNote: () =>
        guard(async () => {
          const kind = get().noteKind ?? 'trick'
          const note = await queued(async () =>
            unwrap(await bridge().note.create({ title: 'Ghi chú mới', kind })),
          )
          patch({ note, noteQuery: '' })
          latest.current = { ...get(), note, noteQuery: '' }
          await loadNotes()
        }),
      saveNote: (input) =>
        guard(async () => {
          const saved = await queued(async () => unwrap(await bridge().note.update(input)))
          if (get().note?.id === saved.id) patch({ note: saved })
          await loadNotes()
        }),
      deleteNote: (id) =>
        guard(async () => {
          await queued(async () => unwrap(await bridge().note.remove(id)))
          if (get().note?.id === id) patch({ note: null })
          await loadNotes()
        }),

      // --------------------------------------------------------------- stats

      showStats: (period) => {
        void guard(() => loadStats(period))
      },

      // ------------------------------------------------------------ settings

      openVaultFolder: () =>
        guard(async () => {
          unwrap(await bridge().vault.openFolder())
        }),
      checkForUpdate: () =>
        guard(async () => patch({ update: unwrap(await bridge().update.check()) })),
      downloadUpdate: () =>
        guard(async () => patch({ update: unwrap(await bridge().update.download()) })),
      installUpdate: () =>
        guard(async () => {
          unwrap(await bridge().update.install())
        }),
    }
  }, [])

  useEffect(() => {
    if (!getBridge()) {
      patch({ status: 'no-bridge' })
      return
    }

    const clock = () => {
      const date = new Date()
      return { today: dayOf(date), now: timeOf(date) }
    }

    const start = clock()
    const first = {
      ...start,
      day: start.today,
      statsPeriod: { by: 'day' as const, period: monthOf(start.today) },
      status: 'ready' as const,
    }
    patch(first)
    latest.current = { ...latest.current, ...first }
    actions.show('checklists')

    const timer = setInterval(() => {
      const before = latest.current
      const time = clock()
      if (time.now === before.now && time.today === before.today) return
      patch(time)
      latest.current = { ...before, ...time }
      // The app was left open past midnight: whoever was looking at today
      // should still be looking at today.
      if (time.today !== before.today && before.day === before.today) {
        if (before.view === 'checklists' && before.checklistTab === 'day') actions.showDay(time.today)
        else patch({ day: time.today })
      }
    }, 20_000)

    // Pushed, not polled; the first `get` covers a check that already finished.
    const updates = bridge().update
    const unsubscribe = updates.onStateChange((update) => patch({ update }))
    void updates.get().then((result) => {
      if (result.ok) patch({ update: result.data })
    })

    return () => {
      clearInterval(timer)
      unsubscribe()
    }
  }, [actions])

  const store = useMemo<Store>(() => ({ ...state, ...actions }), [state, actions])
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}

export function useStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore must be used inside <StoreProvider>')
  return store
}
