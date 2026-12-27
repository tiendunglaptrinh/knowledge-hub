'use client'

import { Boxes, CalendarClock, CalendarDays, ChevronLeft, ChevronRight, ChevronsUp, Columns2, List, Pencil, Plus, Trash2 } from 'lucide-react'
import { useContext, useState, type ReactNode } from 'react'

import type { ChecklistDetail, ChecklistSummary, ChecklistTaskNode, EisenhowerQuadrant, TaskPriority } from '@shared/types'
import {
  addDays,
  dayNumber,
  describeDue,
  formatDay,
  formatDayLong,
  fromDateTimeLocal,
  toDateTimeLocal,
  weekOf,
  weekdayShort,
} from '@/lib/days'
import { DEADLINE_KIND, QUADRANT, QUADRANTS, SIDE, sideOf, type Side } from '@/lib/labels'
import { usePrefs, type ChecklistLayout } from '@/lib/prefs'
import { pendingFrom, useStore } from '@/lib/store'
import { DragContext, LineInput, TaskCards, TaskDialog, TaskDragArea, TaskList, dueOf } from './TaskList'
import {
  Button,
  ConfirmDialog,
  Empty,
  Field,
  IconButton,
  Label,
  Modal,
  ProgressBar,
  ScreenHeader,
  Section,
  Tabs,
  inputClass,
  rowsClass,
} from './ui'

export function ChecklistScreen() {
  const { checklistTab, showDay, showModules, day, module, addDayTasks, addTask } = useStore()
  const [adding, setAdding] = useState(false)
  const daily = checklistTab === 'day'

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader
        title="Checklist"
        actions={
          (daily || module) && (
            <span className="flex items-center gap-3">
              <LayoutSwitch />
              <Button id="btn-add-task" variant="primary" onClick={() => setAdding(true)}>
                <Plus className="size-4" aria-hidden />
                Thêm việc
              </Button>
            </span>
          )
        }
      >
        <Tabs
          idPrefix="tab-checklist"
          label="Loại checklist"
          options={[
            { value: 'day', label: 'Theo ngày', icon: CalendarDays },
            { value: 'module', label: 'Theo module', icon: Boxes },
          ]}
          value={checklistTab}
          onChange={(tab) => (tab === 'day' ? showDay(day) : showModules())}
        />
      </ScreenHeader>
      {checklistTab === 'day' ? <DayView /> : module ? <ModuleView module={module} /> : <ModuleList />}

      {adding && (daily || module) && (
        <TaskDialog
          group={daily ? { priority: 'normal' } : { quadrant: 'do' }}
          onCreate={(task) =>
            daily || !module ? addDayTasks([task]) : addTask({ checklistId: module.id, ...task })
          }
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  )
}

const LAYOUTS: { value: ChecklistLayout; label: string; icon: typeof List }[] = [
  { value: 'board', label: 'Bảng', icon: Columns2 },
  { value: 'list', label: 'Danh sách', icon: List },
]

function LayoutSwitch() {
  const { checklistLayout, setChecklistLayout } = usePrefs()
  return (
    <span role="group" aria-label="Dạng hiển thị" className="flex">
      {LAYOUTS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          id={`layout-${value}`}
          aria-pressed={checklistLayout === value}
          onClick={() => setChecklistLayout(value)}
          className={`-ml-px flex min-h-[30px] items-center gap-1.5 border px-2.5 font-medium transition first:rounded-l last:rounded-r ${
            checklistLayout === value
              ? 'z-10 border-accent bg-accent-soft text-accent'
              : 'border-neutral-line text-ink-1 hover:bg-tint'
          }`}
        >
          <Icon className="size-3.5" aria-hidden />
          {label}
        </button>
      ))}
    </span>
  )
}

// ---------------------------------------------------------------------------
// One day
// ---------------------------------------------------------------------------

function DayView() {
  const { day, today, plan, linked, leftover, deadlines, carryOver } = useStore()
  const { checklistLayout } = usePrefs()

  const pending = day === today && leftover ? pendingFrom(leftover, plan) : []
  const events = deadlines.filter((deadline) => deadline.day === day)
  const tasks = sortForDay([...(plan?.tasks ?? []), ...linked])
  const leaves = tasks.flatMap((task) => (task.children.length > 0 ? task.children : [task]))
  const done = leaves.filter((task) => task.status === 'done').length

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-5 pt-3">
      <WeekStrip />

      <div className="mb-2 mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-semibold">
          {day === today ? `Hôm nay, ${formatDay(day)}` : formatDayLong(day)}
        </h2>
        {leaves.length > 0 && (
          <>
            <ProgressBar done={done} total={leaves.length} label="Tiến độ trong ngày" className="w-40" />
            <p id="day-progress" className="tabular-nums text-ink-2">
              {done === leaves.length ? 'Xong hết' : `Xong ${done}/${leaves.length}`}
            </p>
          </>
        )}
      </div>

      {pending.length > 0 && leftover?.day && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded border border-line py-1.5 pl-3 pr-1.5">
          <span>
            Còn {pending.length} việc chưa xong từ {formatDayLong(leftover.day)}.
          </span>
          <Button id="btn-carry-over" onClick={() => void carryOver()}>
            Chép sang hôm nay
          </Button>
        </div>
      )}

      {events.length > 0 && (
        <ul aria-label="Deadline trong ngày" className={`${rowsClass} mb-3`}>
          {events.map((event) => (
            <li key={event.id} className="flex items-center gap-3 px-3 py-1">
              <CalendarClock className="size-4 shrink-0 text-ink-3" aria-hidden />
              <span className="w-14 shrink-0 whitespace-nowrap tabular-nums text-ink-2">
                {event.time ?? 'Cả ngày'}
              </span>
              <span className={`min-w-0 break-words ${event.doneAt ? 'text-ink-3 line-through' : 'font-medium'}`}>
                {event.title}
              </span>
              {event.place && !event.place.startsWith('http') && (
                <span className="text-ink-3">{event.place}</span>
              )}
              <span className="ml-auto">
                <Label>{DEADLINE_KIND[event.kind]}</Label>
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Keyed by day so a half-typed line does not follow to another date. */}
      {checklistLayout === 'board' ? (
        <Board tasks={tasks} quickAdd={<QuickAdd key={day} />} />
      ) : (
        <TaskDragArea>
          <div className="mb-2">
            <QuickAdd key={day} />
          </div>
          <TaskList tasks={tasks} header />
          {tasks.length === 0 && (
            <Empty title="Chưa có việc nào">Bấm Thêm việc để tạo một việc kèm các việc con.</Empty>
          )}
        </TaskDragArea>
      )}
    </div>
  )
}

/**
 * The day's own tasks and the module tasks due, by priority and then by the
 * nearer deadline. "Làm ngay" ranks with high priority and "Lên lịch" with
 * normal. Ties keep the order the user dragged them into.
 */
function sortForDay(tasks: ChecklistTaskNode[]): ChecklistTaskNode[] {
  const rank = (task: ChecklistTaskNode) =>
    task.quadrant ? QUADRANTS.indexOf(task.quadrant) : task.priority === 'high' ? 0 : 1
  const due = (task: ChecklistTaskNode) => dueOf(task) ?? '9999'
  return [...tasks].sort((a, b) => rank(a) - rank(b) || due(a).localeCompare(due(b)))
}

/** One line for a task that needs nothing but a name. */
function QuickAdd() {
  const { addDayTasks } = useStore()
  const [priority, setPriority] = useState<TaskPriority>('normal')
  return (
    <LineInput
      id="input-new-task"
      autoFocus={false}
      placeholder="Thêm nhanh, nhấn Enter"
      onSubmit={(titles) => addDayTasks(titles.map((title) => ({ title, priority })))}
    >
      <IconButton
        id="btn-new-task-star"
        label={priority === 'high' ? 'Việc thêm mới có ưu tiên cao' : 'Thêm với ưu tiên cao'}
        pressed={priority === 'high'}
        onClick={() => setPriority(priority === 'high' ? 'normal' : 'high')}
      >
        <ChevronsUp className={priority === 'high' ? 'text-alert' : 'opacity-50'} strokeWidth={2.5} />
      </IconButton>
    </LineInput>
  )
}

function Board({ tasks, quickAdd }: { tasks: ChecklistTaskNode[]; quickAdd?: ReactNode }) {
  return (
    <TaskDragArea>
      <div className="grid min-h-80 flex-1 grid-cols-2 grid-rows-[minmax(0,1fr)] gap-2">
        <Column side="todo" tasks={tasks}>
          {quickAdd}
        </Column>
        <Column side="done" tasks={tasks} />
      </div>
    </TaskDragArea>
  )
}

/** Dropping a task or a sub-task here ticks or un-ticks it. */
function Column({ side, tasks, children }: { side: Side; tasks: ChecklistTaskNode[]; children?: ReactNode }) {
  const { updateTask } = useStore()
  const { dragged, setDragged } = useContext(DragContext)
  const [over, setOver] = useState(false)

  const accepts = dragged !== null && sideOf(dragged.status) !== side
  // Counted as progress is: a task broken down counts as its sub-tasks.
  const count = tasks
    .flatMap((task) => (task.children.length > 0 ? task.children : [task]))
    .filter((task) => sideOf(task.status) === side).length

  return (
    <section
      id={`column-${side}`}
      onDragOver={(event) => {
        if (!accepts) return
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={(event) => {
        setOver(false)
        if (!accepts || !dragged) return
        event.preventDefault()
        void updateTask({ id: dragged.id, status: side })
        setDragged(null)
      }}
      className={`flex min-h-0 min-w-0 flex-col rounded-md p-1 transition
        ${accepts && over ? 'bg-accent-soft ring-2 ring-inset ring-accent' : 'bg-desk'}`}
    >
      <h3 className="flex items-center gap-2 px-2 pb-2 pt-1.5 text-xs font-medium text-ink-2">
        {SIDE[side]}
        <span className="text-ink-3">{count}</span>
      </h3>
      <div className="min-h-0 overflow-y-auto">
        <TaskCards tasks={tasks} side={side} />
      </div>
      {count === 0 && (
        <p className="px-2 py-3 text-center text-xs text-ink-3">
          {side === 'done'
            ? 'Kéo việc hoặc việc con sang đây khi xong'
            : tasks.length > 0
              ? 'Không còn việc nào'
              : 'Chưa có việc nào'}
        </p>
      )}
      {children && <div className="mt-1 shrink-0">{children}</div>}
    </section>
  )
}

function WeekStrip() {
  const { day, today, week, showDay } = useStore()
  const plans = new Map(week.map((progress) => [progress.day, progress]))

  return (
    <div className="flex shrink-0 items-center gap-1">
      <IconButton id="btn-prev-week" label="Tuần trước" onClick={() => showDay(addDays(day, -7))}>
        <ChevronLeft />
      </IconButton>
      <div className="grid flex-1 grid-cols-7 gap-1">
        {weekOf(day).map((date) => {
          const progress = plans.get(date)
          const selected = date === day
          return (
            <button
              key={date}
              id={`day-${date}`}
              onClick={() => showDay(date)}
              aria-pressed={selected}
              aria-label={`${formatDayLong(date)}${progress ? `, xong ${progress.done}/${progress.total}` : ''}`}
              className={`whitespace-nowrap rounded border px-2 pb-1.5 pt-1 text-left transition
                ${selected ? 'border-accent bg-accent-soft' : 'border-transparent hover:bg-tint'}`}
            >
              <span className="flex items-baseline justify-between gap-1">
                <span className={date === today ? 'font-semibold text-accent' : 'font-medium'}>
                  {weekdayShort(date)} {dayNumber(date)}
                </span>
                <span className="text-[11px] tabular-nums text-ink-3">
                  {progress ? `${progress.done}/${progress.total}` : ''}
                </span>
              </span>
              <span aria-hidden className={`mt-1 block h-[3px] overflow-hidden rounded-full ${progress ? 'bg-track' : ''}`}>
                {progress && (
                  <span
                    className="block h-full bg-done"
                    style={{ width: `${(progress.done / Math.max(progress.total, 1)) * 100}%` }}
                  />
                )}
              </span>
            </button>
          )
        })}
      </div>
      <IconButton id="btn-next-week" label="Tuần sau" onClick={() => showDay(addDays(day, 7))}>
        <ChevronRight />
      </IconButton>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Modules
// ---------------------------------------------------------------------------

function ModuleList() {
  const { modules, createModule } = useStore()
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')

  const finished = (m: ChecklistSummary) => m.progress.total > 0 && m.progress.done === m.progress.total
  const open = modules.filter((m) => !finished(m))
  const done = modules.filter(finished)

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-3">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (title.trim()) void createModule(title, fromDateTimeLocal(due && `${due}T23:59`))
        }}
        className="mb-5 flex flex-wrap items-end gap-3 border-b border-line pb-4"
      >
        <Field id="module-title" label="Module mới">
          <input
            id="module-title"
            className={inputClass}
            value={title}
            maxLength={200}
            placeholder="Tên module"
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <div className="w-44">
          <Field id="module-due" label="Hạn">
            <input
              id="module-due"
              type="date"
              className={inputClass}
              value={due}
              onChange={(event) => setDue(event.target.value)}
            />
          </Field>
        </div>
        <Button id="btn-create-module" variant="primary" type="submit" disabled={!title.trim()} className="!min-h-[34px]">
          Tạo module
        </Button>
      </form>

      {modules.length === 0 && (
        <Empty title="Chưa có module nào">
          Module dành cho việc kéo dài nhiều ngày: một môn cần ôn, một đồ án, một dự án.
        </Empty>
      )}
      <ModuleRows modules={open} />
      {done.length > 0 && (
        <div className="mt-6">
          <Section title="Đã xong" count={done.length}>
            <ModuleRows modules={done} />
          </Section>
        </div>
      )}
    </div>
  )
}

function ModuleRows({ modules }: { modules: ChecklistSummary[] }) {
  const { openModule, today } = useStore()
  if (modules.length === 0) return null

  return (
    <ul className={rowsClass}>
      {modules.map((module) => {
        const { done, total } = module.progress
        const due = module.dueAt && !(total > 0 && done === total) ? describeDue(module.dueAt, today) : null
        return (
          <li key={module.id}>
            <button
              id={`module-${module.id}`}
              onClick={() => void openModule(module.id)}
              className="flex w-full items-center gap-5 px-3 py-2 text-left transition hover:bg-desk"
            >
              <span className="min-w-0 flex-1">
                <span className="block break-words font-medium">{module.title}</span>
                </span>
              {due && <Label tone={due.late ? 'alert' : 'neutral'}>{due.label}</Label>}
              <ProgressBar done={done} total={total} label={`Tiến độ ${module.title}`} className="w-40" />
              <span className="w-16 text-right text-[13px] font-medium tabular-nums text-ink-2">
                {done}/{total}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function ModuleView({ module }: { module: ChecklistDetail }) {
  const { closeModule, deleteModule, today } = useStore()
  const { checklistLayout } = usePrefs()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const { done, total } = module.progress
  const due = module.dueAt ? describeDue(module.dueAt, today) : null

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-5 pt-3">
      <p>
        <button id="btn-back-to-modules" onClick={closeModule} className="text-ink-2 hover:text-accent hover:underline">
        Tất cả module
      </button>
      <span aria-hidden className="mx-2 text-ink-3">/</span>
      <span className="text-ink-3">{module.title}</span>
      </p>

      <div className="mb-3 mt-1 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 id="module-heading" className="break-words text-base font-semibold leading-6">
            {module.title}
          </h2>
          {module.description && (
            <p className="max-w-3xl whitespace-pre-wrap break-words text-ink-2">{module.description}</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <ProgressBar done={done} total={total} label="Tiến độ module" className="w-48" />
            <span className="tabular-nums text-ink-2">
              Xong {done}/{total}
            </span>
            {due && <Label tone={due.late && done < total ? 'alert' : 'neutral'}>{due.label}</Label>}
          </div>
        </div>
        <IconButton id="btn-edit-module" label="Sửa tên, hạn và mô tả" onClick={() => setEditing(true)}>
          <Pencil />
        </IconButton>
        <IconButton id="btn-delete-module" label="Xoá module" danger onClick={() => setDeleting(true)}>
          <Trash2 />
        </IconButton>
      </div>

      {checklistLayout === 'board' ? (
        <Board tasks={module.tasks} />
      ) : (
        <TaskDragArea>
          {QUADRANTS.map((quadrant) => (
            <Quadrant key={quadrant} module={module} quadrant={quadrant} />
          ))}
        </TaskDragArea>
      )}

      {editing && <ModuleDialog module={module} onClose={() => setEditing(false)} />}
      {deleting && (
        <ConfirmDialog
          id="modal-delete-module"
          title="Xoá module?"
          body={`“${module.title}” và toàn bộ ${total} việc bên trong sẽ bị xoá hẳn.`}
          confirmLabel="Xoá module"
          onCancel={() => setDeleting(false)}
          onConfirm={() => void deleteModule(module.id)}
        />
      )}
    </div>
  )
}

/** One group of the module, by urgency and importance. */
function Quadrant({ module, quadrant }: { module: ChecklistDetail; quadrant: EisenhowerQuadrant }) {
  const { addTask } = useStore()
  const tasks = module.tasks.filter((task) => task.quadrant === quadrant)
  const { label, hint } = QUADRANT[quadrant]

  return (
    <div id={`quadrant-${quadrant}`}>
      <Section title={label} hint={hint} count={tasks.length}>
        <TaskList tasks={tasks} />
        <DropIntoEmpty quadrant={quadrant} empty={tasks.length === 0} />
        <div className="mt-1.5">
          <LineInput
            id={`input-${quadrant}`}
            autoFocus={false}
            placeholder="Thêm nhanh, nhấn Enter"
            onSubmit={async (titles) => {
              for (const title of titles) {
                if (!(await addTask({ checklistId: module.id, title, quadrant }))) return false
              }
              return true
            }}
          />
        </div>
      </Section>
    </div>
  )
}

function DropIntoEmpty({ quadrant, empty }: { quadrant: EisenhowerQuadrant; empty: boolean }) {
  const { updateTask } = useStore()
  const { dragged, setDragged } = useContext(DragContext)
  const [over, setOver] = useState(false)
  if (!empty || !dragged || dragged.parentId !== null) return null

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        void updateTask({ id: dragged.id, quadrant })
        setDragged(null)
      }}
      className={`mt-2 rounded-md border-2 border-dashed py-3 text-center text-ink-2
        ${over ? 'border-accent bg-accent-soft' : 'border-line'}`}
    >
      Thả vào đây
    </div>
  )
}

function ModuleDialog({ module, onClose }: { module: ChecklistDetail; onClose: () => void }) {
  const { updateModule } = useStore()
  const [title, setTitle] = useState(module.title ?? '')
  const [due, setDue] = useState(toDateTimeLocal(module.dueAt))
  const [description, setDescription] = useState(module.description ?? '')

  return (
    <Modal
      id="modal-module"
      title="Sửa module"
      onClose={onClose}
      onSubmit={async () => {
        if (!title.trim()) return
        const ok = await updateModule({
          id: module.id,
          title,
          dueAt: fromDateTimeLocal(due),
          description: description.trim() || null,
        })
        if (ok) onClose()
      }}
      footer={
        <>
          <Button id="btn-cancel-module" onClick={onClose}>
            Huỷ
          </Button>
          <Button id="btn-save-module" variant="primary" type="submit" disabled={!title.trim()}>
            Lưu thay đổi
          </Button>
        </>
      }
    >
      <Field id="edit-module-title" label="Tên">
        <input
          id="edit-module-title"
          placeholder="Tên module"
          className={inputClass}
          value={title}
          autoFocus
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
        />
      </Field>
      <Field id="edit-module-due" label="Hạn" optional>
        <input
          id="edit-module-due"
          type="datetime-local"
          className={inputClass}
          value={due}
          onChange={(event) => setDue(event.target.value)}
        />
      </Field>
      <Field id="edit-module-description" label="Mô tả" optional>
        <textarea
          id="edit-module-description"
          placeholder="Mô tả ngắn về module"
          className={`${inputClass} min-h-24 resize-y`}
          value={description}
          maxLength={2000}
          onChange={(event) => setDescription(event.target.value)}
        />
      </Field>
    </Modal>
  )
}
