'use client'

import { Boxes, ChevronDown, ChevronRight, ChevronsUp, Equal, GripVertical, ListPlus, Plus, Trash2, X } from 'lucide-react'
import { createContext, useContext, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'

import type {
  ChecklistTaskNode,
  EisenhowerQuadrant,
  NewChecklistTask,
  TaskPriority,
  TaskStatus,
  UpdateChecklistTaskInput,
} from '@shared/types'
import { describeDue, fromDateTimeLocal, toDateTimeLocal } from '@/lib/days'
import { QUADRANT, QUADRANTS, STATUS, STATUSES, sideOf } from '@/lib/labels'
import { useStore } from '@/lib/store'
import { Button, Choice, ConfirmDialog, Field, IconButton, Label, Modal, Tick, inputClass } from './ui'

/**
 * Which task is being dragged. Shared across every list of one plan, because a
 * task may be dropped into another group: dropping it there *is* changing its
 * priority.
 */
type Regroup = Pick<UpdateChecklistTaskInput, 'priority' | 'quadrant'>
export const DragContext = createContext<{
  dragged: ChecklistTaskNode | null
  setDragged: (task: ChecklistTaskNode | null) => void
}>({ dragged: null, setDragged: () => undefined })

export function TaskDragArea({ children }: { children: ReactNode }) {
  const [dragged, setDragged] = useState<ChecklistTaskNode | null>(null)
  return <DragContext.Provider value={{ dragged, setDragged }}>{children}</DragContext.Provider>
}

/** What has to change for `task` to belong with `target`; undefined if nothing. */
function regroupFor(task: ChecklistTaskNode, target: ChecklistTaskNode): Regroup | undefined {
  if (task.priority !== target.priority && target.priority) return { priority: target.priority }
  if (task.quadrant !== target.quadrant && target.quadrant) return { quadrant: target.quadrant }
  return undefined
}

/** Widths shared by the header and every row, sub-tasks included, so columns line up. */
const COLUMN = { priority: 'w-32 shrink-0 px-2', due: 'w-32 shrink-0 px-2', status: 'w-28 shrink-0 px-2' }

/** A table of tasks: name, priority where the plan has one, due time, status. */
export function TaskList({ tasks, header = false }: { tasks: ChecklistTaskNode[]; header?: boolean }) {
  if (tasks.length === 0) return null
  const ranked = tasks.some((task) => task.priority !== null || task.module)
  return (
    <div className="rounded border border-line bg-page">
      {header && (
        <div
          aria-hidden
          className="flex rounded-t border-b border-line bg-desk px-1 text-xs font-semibold text-ink-2 *:border-line *:py-1.5
            [&>*+*]:border-l"
        >
          <span className="flex-1 pl-6">Việc</span>
          {ranked && <span className={COLUMN.priority}>Ưu tiên</span>}
          <span className={COLUMN.due}>Hạn</span>
          <span className={COLUMN.status}>Trạng thái</span>
        </div>
      )}
      <ul className="divide-y divide-line">
        {tasks.map((task, index) => (
          <TaskRow key={task.id} task={task} ranked={ranked} previous={tasks[index - 1]} next={tasks[index + 1]} />
        ))}
      </ul>
    </div>
  )
}

const STATUS_TONE: Record<TaskStatus, string> = {
  todo: 'border-neutral-line bg-tint text-ink-1',
  doing: 'border-doing-line bg-doing-soft text-doing',
  done: 'border-ok-line bg-ok-soft text-ok',
}

/** The status as a label that is also the control that changes it. */
function StatusSelect({ task }: { task: ChecklistTaskNode }) {
  const { updateTask } = useStore()
  return (
    <span className={`relative inline-flex rounded-[3px] border hover:brightness-110 ${STATUS_TONE[task.status]}`}>
      <select
        id={`status-${task.id}`}
        aria-label={`Trạng thái: ${task.title}`}
        value={task.status}
        onChange={(event) => void updateTask({ id: task.id, status: event.target.value as TaskStatus })}
        className="h-5 cursor-pointer appearance-none rounded-[3px] bg-transparent pl-1.5 pr-5 text-xs font-medium"
      >
        {STATUSES.map((value) => (
          <option
            key={value}
            value={value}
            // With sub-tasks, "in progress" follows from them.
            disabled={value === 'doing' && task.children.length > 0}
            className="bg-page text-ink-1"
          >
            {STATUS[value]}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-1 top-1 size-3" />
    </span>
  )
}

/**
 * Cards of one board column.
 *
 * A task whose sub-tasks are partly done shows on both sides, each holding the
 * sub-tasks that belong there: that is what lets one sub-task be dragged over
 * without its siblings.
 */
export function TaskCards({ tasks, side }: { tasks: ChecklistTaskNode[]; side: 'todo' | 'done' }) {
  const own = tasks.filter((task) => sideOf(task.status) === side)
  return (
    <ul className="flex flex-col gap-1">
      {tasks.map((task) => {
        if (sideOf(task.status) !== side) {
          const steps = side === 'done' ? task.children.filter((step) => step.status === 'done') : []
          return steps.length > 0 ? <PartialCard key={task.id} task={task} steps={steps} /> : null
        }
        const index = own.indexOf(task)
        return <TaskRow key={task.id} task={task} board previous={own[index - 1]} next={own[index + 1]} />
      })}
    </ul>
  )
}

/** The finished sub-tasks of a task that is itself still to do. */
function PartialCard({ task, steps }: { task: ChecklistTaskNode; steps: ChecklistTaskNode[] }) {
  return (
    <li id={`partial-${task.id}`} className="relative rounded bg-card py-1.5 pl-3 pr-1.5 shadow-card">
      <span aria-hidden className={`absolute inset-y-1.5 left-[5px] w-[3px] ${stripeOf(task)}`} />
      <p className="break-words px-1.5 pb-0.5 text-xs text-ink-3">{task.title}</p>
      <ul>
        {steps.map((step, index) => (
          <TaskRow key={step.id} task={step} board previous={steps[index - 1]} next={steps[index + 1]} />
        ))}
      </ul>
    </li>
  )
}

/** A card's colour says its priority, or its group in a module. */
function stripeOf(task: ChecklistTaskNode): string {
  if (task.quadrant) return QUADRANT_STRIPE[task.quadrant]
  return task.priority === 'high' ? 'bg-stripe-red' : 'bg-stripe-amber'
}
const QUADRANT_STRIPE: Record<EisenhowerQuadrant, string> = {
  do: 'bg-stripe-red',
  schedule: 'bg-stripe-blue',
  delegate: 'bg-stripe-purple',
  eliminate: 'bg-stripe-grey',
}

/** A task's own deadline, or the one its module gives it. */
export const dueOf = (task: ChecklistTaskNode) => task.dueAt ?? task.module?.dueAt ?? null

/** On a day, deadlines order the tasks, so only equal ones can swap places. */
const canSwap = (a: ChecklistTaskNode, b: ChecklistTaskNode) =>
  a.checklistId === b.checklistId &&
  ((a.priority === null && !a.module) || dueOf(a) === dueOf(b))

function TaskRow({
  task,
  board = false,
  ranked = false,
  previous,
  next,
}: {
  task: ChecklistTaskNode
  /** On a board the whole row or card is what is dragged. */
  board?: boolean
  /** In a list: whether there is a priority column. */
  ranked?: boolean
  previous?: ChecklistTaskNode | undefined
  next?: ChecklistTaskNode | undefined
}) {
  const { updateTask, deleteTask, moveTask, addTask, openModule, showModules, today } = useStore()
  const { dragged, setDragged } = useContext(DragContext)

  const child = task.parentId !== null
  const done = task.status === 'done'
  const card = board && !child
  const hasSteps = task.children.length > 0
  // Sub-tasks already done are on the other side of the board.
  const steps = card && !done ? task.children.filter((step) => step.status !== 'done') : task.children

  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [open, setOpen] = useState(!done)
  const [drop, setDrop] = useState<'before' | 'after' | null>(null)

  const dueAt = dueOf(task)
  const due = dueAt ? describeDue(dueAt, today) : null
  const droppable =
    dragged !== null &&
    dragged.id !== task.id &&
    canSwap(dragged, task) &&
    dragged.parentId === task.parentId &&
    // On a board the other column's card is the column's to catch, as a status.
    (!board || (sideOf(dragged.status) === sideOf(task.status) && dragged.quadrant === task.quadrant))

  function onDragOver(event: DragEvent) {
    if (!droppable) return
    event.preventDefault()
    event.stopPropagation()
    const box = event.currentTarget.getBoundingClientRect()
    setDrop(event.clientY < box.top + box.height / 2 ? 'before' : 'after')
  }

  function onDrop(event: DragEvent) {
    if (!droppable || !dragged || !drop) return
    event.preventDefault()
    event.stopPropagation()
    void moveTask({ id: dragged.id, targetId: task.id, position: drop }, regroupFor(dragged, task))
    setDrop(null)
    setDragged(null)
  }

  const dragSource = {
    draggable: true,
    onDragStart: (event: DragEvent) => {
      event.stopPropagation()
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', task.title)
      setDragged(task)
    },
    onDragEnd: () => setDragged(null),
  }

  const stepsToggle = hasSteps && (
    <button
      id={`btn-steps-${task.id}`}
      onClick={() => setOpen(!open)}
      aria-expanded={open}
      title={open ? 'Thu gọn việc con' : 'Xem việc con'}
      className="-ml-1 flex h-6 shrink-0 items-center gap-1 rounded px-1 text-xs tabular-nums text-ink-2 hover:bg-tint"
    >
      {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
      {task.progress.done}/{task.progress.total} việc con
    </button>
  )
  const dueLabel = due && !done && <Label tone={due.late ? 'alert' : 'neutral'}>{due.label}</Label>
  const hoverActions = (
    <span className="flex shrink-0 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
      {!child && (
        <IconButton
          id={`btn-add-step-${task.id}`}
          label="Chia thành việc con"
          onClick={() => {
            setOpen(true)
            setAdding(true)
          }}
        >
          <ListPlus />
        </IconButton>
      )}
      {/* Deleting from a day would also take the task out of its module. */}
      {!task.module && (
        <IconButton
          id={`btn-delete-task-${task.id}`}
          label="Xoá việc"
          danger
          onClick={() => (hasSteps ? setConfirming(true) : void deleteTask(task.id))}
        >
          <Trash2 />
        </IconButton>
      )}
    </span>
  )
  const { module } = task
  const moduleLink = module && (
    <button
      id={`btn-open-module-${task.id}`}
      title="Mở module này"
      onClick={() => {
        showModules()
        void openModule(module.id)
      }}
      className="flex min-w-0 max-w-full items-center gap-1 text-left text-xs text-ink-3 hover:text-accent hover:underline"
    >
      <Boxes className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{module.title}</span>
    </button>
  )
  const priority = task.priority !== null && (
    <IconButton
      id={`btn-star-${task.id}`}
      label={task.priority === 'high' ? 'Ưu tiên cao, bấm để bỏ' : 'Đặt ưu tiên cao'}
      pressed={task.priority === 'high'}
      onClick={() => void updateTask({ id: task.id, priority: task.priority === 'high' ? 'normal' : 'high' })}
    >
      {task.priority === 'high' ? (
        <ChevronsUp className="text-alert" strokeWidth={2.5} />
      ) : (
        <Equal className="text-medium" strokeWidth={2.5} />
      )}
    </IconButton>
  )

  return (
    <li
      id={`task-${task.id}`}
      onDragOver={onDragOver}
      onDragLeave={() => setDrop(null)}
      onDrop={onDrop}
      {...(board ? dragSource : {})}
      className={`relative ${
        card
          ? `cursor-grab rounded bg-card py-1 pl-3 pr-1.5 shadow-card hover:bg-tint ${dragged?.id === task.id ? 'opacity-50' : ''}`
          : child
            ? board
              ? `cursor-grab rounded hover:bg-page ${dragged?.id === task.id ? 'opacity-50' : ''}`
              : ''
            : 'px-1 py-0.5 first:rounded-t last:rounded-b hover:bg-card'
      }`}
    >
      {card && <span aria-hidden className={`absolute inset-y-1.5 left-[5px] w-[3px] ${stripeOf(task)}`} />}
      {drop && droppable && (
        <span
          aria-hidden
          className={`absolute inset-x-0 z-10 h-[2px] bg-accent ${drop === 'before' ? '-top-[5px]' : '-bottom-[5px]'}`}
        />
      )}

      <div className="group">
        <div className="flex items-start">
          {!board && (
            <span
              {...dragSource}
              title="Kéo để đổi thứ tự"
              className="flex h-7 w-4 shrink-0 cursor-grab items-center justify-center text-ink-3 opacity-0
                transition group-hover:opacity-100"
            >
              <GripVertical className="size-4" aria-hidden />
            </span>
          )}

          <Tick
            id={`tick-${task.id}`}
            done={done}
            small={child}
            label={`Đã xong: ${task.title}`}
            onToggle={() => void updateTask({ id: task.id, status: done ? 'todo' : 'done' })}
          />

          <div className="min-w-0 flex-1 py-1">
            <button
              id={`btn-edit-task-${task.id}`}
              onClick={() => setEditing(true)}
              onKeyDown={(event) => {
                // The keyboard's way of dragging.
                if (!event.altKey) return
                const target = event.key === 'ArrowUp' ? previous : event.key === 'ArrowDown' ? next : null
                if (!target || !canSwap(task, target)) return
                event.preventDefault()
                void moveTask({
                  id: task.id,
                  targetId: target.id,
                  position: event.key === 'ArrowUp' ? 'before' : 'after',
                })
              }}
              title="Bấm để xem và sửa, Alt + ↑ ↓ để đổi thứ tự"
              className={`max-w-full break-words text-left hover:underline
                ${done ? 'text-ink-2' : 'text-ink-1'}`}
            >
              {task.title}
            </button>
            {task.description && (
              <p className="line-clamp-2 whitespace-pre-wrap break-words text-xs text-ink-3">
                {task.description}
              </p>
            )}
            {moduleLink}
          </div>

          {card && priority}
          {!card && (
            <span className="flex min-h-7 shrink-0 items-center gap-1.5 pl-2">
              {hoverActions}
              {stepsToggle}
            </span>
          )}
          {!board && (
            <span className="flex min-h-7 shrink-0 items-center">
              {ranked && (
                <span className={COLUMN.priority}>
                  {task.module && task.quadrant && (
                    <span className="text-xs text-ink-2">{QUADRANT[task.quadrant].label}</span>
                  )}
                  {task.priority && (
                    <button
                      id={`btn-star-${task.id}`}
                      aria-pressed={task.priority === 'high'}
                      title={task.priority === 'high' ? 'Bấm để bỏ ưu tiên cao' : 'Bấm để đặt ưu tiên cao'}
                      onClick={() =>
                        void updateTask({ id: task.id, priority: task.priority === 'high' ? 'normal' : 'high' })
                      }
                      className="-ml-1 flex h-7 items-center gap-1 whitespace-nowrap rounded px-1 text-xs text-ink-2 hover:bg-tint"
                    >
                      {task.priority === 'high' ? (
                        <ChevronsUp className="size-4 text-alert" strokeWidth={2.5} aria-hidden />
                      ) : (
                        <Equal className="size-4 text-medium" strokeWidth={2.5} aria-hidden />
                      )}
                      {task.priority === 'high' ? 'Cao' : 'Bình thường'}
                    </button>
                  )}
                </span>
              )}
              <span className={COLUMN.due}>{dueLabel}</span>
              <span className={COLUMN.status}>
                <StatusSelect task={task} />
              </span>
            </span>
          )}
        </div>

        {card && (
          <>
            <span className="pointer-events-none absolute right-9 top-1 rounded bg-tint opacity-0
                group-focus-within:pointer-events-auto group-focus-within:opacity-100
                group-hover:pointer-events-auto group-hover:opacity-100">{hoverActions}</span>
            {(task.quadrant || dueLabel || stepsToggle) && (
              <div className="flex flex-wrap items-center gap-1.5 pb-1 pl-7">
                {task.quadrant && <Label>{QUADRANT[task.quadrant].label}</Label>}
                {dueLabel}
                {stepsToggle}
              </div>
            )}
          </>
        )}
      </div>

      {open && (steps.length > 0 || adding) && (
        <div className={card ? 'ml-5' : 'ml-11'}>
          <ul>
            {steps.map((step, index) => (
              <TaskRow
                key={step.id}
                task={step}
                board={board}
                ranked={ranked}
                previous={steps[index - 1]}
                next={steps[index + 1]}
              />
            ))}
          </ul>
          {adding && (
            <LineInput
              id={`input-step-${task.id}`}
              placeholder="Việc con, Enter để thêm tiếp"
              onSubmit={async (titles) => {
                for (const title of titles) {
                  const ok = await addTask({ checklistId: task.checklistId, parentId: task.id, title })
                  if (!ok) return false
                }
                return true
              }}
              onClose={() => setAdding(false)}
            />
          )}
        </div>
      )}

      {editing && (
        // The row is draggable; selecting text in its dialog must not drag it.
        <div
          draggable
          onDragStart={(event) => {
            event.preventDefault()
            event.stopPropagation()
          }}
        >
          <TaskDialog task={task} onClose={() => setEditing(false)} />
        </div>
      )}
      {confirming && (
        <ConfirmDialog
          id="modal-delete-task"
          title="Xoá việc này?"
          body={`“${task.title}” và ${task.children.length} việc con bên trong sẽ bị xoá hẳn.`}
          confirmLabel="Xoá việc"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false)
            void deleteTask(task.id)
          }}
        />
      )}
    </li>
  )
}

interface Step {
  key: number
  /** Absent for one not saved yet. */
  id?: string
  title: string
}

let nextKey = 0
const newStep = (title = ''): Step => ({ key: (nextKey += 1), title })

/**
 * A task and its sub-tasks in one form, for adding and for editing.
 *
 * Adding goes out as a single call, so a task never appears without the
 * sub-tasks typed under it.
 */
export function TaskDialog({
  task,
  group,
  onCreate,
  onClose,
}: {
  /** Absent when adding. */
  task?: ChecklistTaskNode
  /** When adding: the priority or quadrant to start from. */
  group?: { priority?: TaskPriority; quadrant?: EisenhowerQuadrant }
  onCreate?: (task: NewChecklistTask) => Promise<boolean>
  onClose: () => void
}) {
  const { updateTask, addTask, deleteTask, error } = useStore()
  const nested = Boolean(task?.parentId)
  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [due, setDue] = useState(toDateTimeLocal(task?.dueAt ?? null))
  const [priority, setPriority] = useState(task ? task.priority : (group?.priority ?? null))
  const [quadrant, setQuadrant] = useState(task ? task.quadrant : (group?.quadrant ?? null))
  const [steps, setSteps] = useState<Step[]>(() => [
    ...(task?.children ?? []).map((step) => ({ ...newStep(step.title), id: step.id })),
    newStep(),
  ])
  const [failed, setFailed] = useState(false)
  const [created, setCreated] = useState<string | null>(null)

  const id = task?.id ?? 'new'
  const filled = steps.filter((step) => step.title.trim().length > 0)

  async function create(): Promise<boolean> {
    if (!onCreate) return false
    return onCreate({
      title,
      ...(description.trim() ? { description } : {}),
      dueAt: fromDateTimeLocal(due),
      ...(priority ? { priority } : {}),
      ...(quadrant ? { quadrant } : {}),
      children: filled.map((step) => ({ title: step.title })),
    })
  }

  async function update(current: ChecklistTaskNode): Promise<boolean> {
    const ok = await updateTask({
      id: current.id,
      title,
      description: description.trim() || null,
      dueAt: fromDateTimeLocal(due),
      ...(priority && priority !== current.priority ? { priority } : {}),
      ...(quadrant && quadrant !== current.quadrant ? { quadrant } : {}),
    })
    if (!ok) return false
    for (const old of current.children) {
      const kept = filled.find((step) => step.id === old.id)
      if (!kept) {
        if (!(await deleteTask(old.id))) return false
      } else if (kept.title.trim() !== old.title) {
        if (!(await updateTask({ id: old.id, title: kept.title }))) return false
      }
    }
    for (const step of filled) {
      if (step.id) continue
      const added = await addTask({ checklistId: current.checklistId, parentId: current.id, title: step.title })
      if (!added) return false
    }
    return true
  }

  async function save(another: boolean) {
    if (title.trim().length === 0) return
    const ok = await (task ? update(task) : create())
    setFailed(!ok)
    if (!ok) return
    if (!another) return onClose()
    // Priority and group stay: a run of tasks usually shares them.
    setCreated(title.trim())
    setTitle('')
    setDescription('')
    setDue('')
    setSteps([newStep()])
    document.getElementById(`edit-title-${id}`)?.focus()
  }

  return (
    <Modal
      id="modal-task"
      title={task ? (nested ? 'Sửa việc con' : 'Sửa việc') : 'Thêm việc'}
      onClose={onClose}
      onSubmit={() => void save(false)}
      footer={
        <>
          {created && (
            <p role="status" className="mr-auto min-w-0 self-center truncate text-ink-2">
              Đã thêm “{created}”
            </p>
          )}
          <Button id={`btn-cancel-task-${id}`} onClick={onClose}>
            {created ? 'Đóng' : 'Huỷ'}
          </Button>
          {!task && (
            <Button id="btn-save-another" disabled={title.trim().length === 0} onClick={() => void save(true)}>
              Thêm và nhập tiếp
            </Button>
          )}
          <Button
            id={`btn-save-task-${id}`}
            variant="primary"
            type="submit"
            disabled={title.trim().length === 0}
          >
            {task ? 'Lưu' : 'Thêm việc'}
          </Button>
        </>
      }
    >
      <Field id={`edit-title-${id}`} label="Tên việc">
        <input
          id={`edit-title-${id}`}
          placeholder="Tên việc cần làm"
          className={inputClass}
          value={title}
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
        />
      </Field>
      {!nested && <StepsEditor steps={steps} onChange={setSteps} />}
      {priority && (
        <Group label="Mức ưu tiên">
          <Choice
            idPrefix="edit-priority"
            label="Mức ưu tiên"
            options={[
              { value: 'normal', label: 'Bình thường' },
              { value: 'high', label: 'Cao' },
            ]}
            value={priority}
            onChange={setPriority}
          />
        </Group>
      )}
      {quadrant && (
        <Group label="Nhóm">
          <Choice<EisenhowerQuadrant>
            idPrefix="edit-quadrant"
            label="Nhóm"
            options={QUADRANTS.map((value) => ({ value, label: QUADRANT[value].label }))}
            value={quadrant}
            onChange={setQuadrant}
          />
        </Group>
      )}
      <Field id={`edit-due-${id}`} label="Hạn" optional>
        <input
          id={`edit-due-${id}`}
          type="datetime-local"
          className={inputClass}
          value={due}
          onChange={(event) => setDue(event.target.value)}
        />
      </Field>
      <Field id={`edit-description-${id}`} label="Mô tả" optional>
        <textarea
          id={`edit-description-${id}`}
          placeholder="Thông tin thêm về việc này"
          className={`${inputClass} min-h-20 resize-y`}
          value={description}
          maxLength={2000}
          onChange={(event) => setDescription(event.target.value)}
        />
      </Field>
      {failed && error && (
        <p role="alert" className="font-medium text-alert">
          {error}
        </p>
      )}
    </Modal>
  )
}

/** One line per sub-task. Enter opens the next line, as in any list editor. */
function StepsEditor({ steps, onChange }: { steps: Step[]; onChange: (steps: Step[]) => void }) {
  const box = useRef<HTMLDivElement>(null)
  /** The line to focus once it exists. */
  const focus = useRef<number | null>(null)

  useEffect(() => {
    if (focus.current === null) return
    box.current?.querySelector<HTMLInputElement>(`[data-step="${focus.current}"]`)?.focus()
    focus.current = null
  }, [steps])

  function insertAfter(index: number, titles: string[]) {
    const added = titles.map((title) => newStep(title))
    focus.current = added[added.length - 1]?.key ?? null
    onChange([...steps.slice(0, index + 1), ...added, ...steps.slice(index + 1)])
  }
  function remove(index: number) {
    const near = steps[index - 1] ?? steps[index + 1]
    focus.current = near?.key ?? null
    onChange(steps.length === 1 ? [newStep()] : steps.filter((_, at) => at !== index))
  }

  return (
    <Group label="Việc con" optional>
      <div ref={box} className="flex flex-col gap-1.5">
        {steps.map((step, index) => (
          <div key={step.key} className="flex items-center gap-1">
            <input
              id={`step-${index}`}
              data-step={step.key}
              aria-label={`Việc con ${index + 1}`}
              className={inputClass}
              value={step.title}
              maxLength={200}
              placeholder="Tên việc con, Enter để thêm dòng"
              onChange={(event) =>
                onChange(steps.map((other) => (other === step ? { ...step, title: event.target.value } : other)))
              }
              onKeyDown={(event) => {
                // Enter while an input method is composing only accepts the word.
                if (event.nativeEvent.isComposing) return
                if (event.key === 'Enter' && !event.ctrlKey) {
                  event.preventDefault()
                  if (step.title.trim()) insertAfter(index, [''])
                } else if (event.key === 'Backspace' && step.title === '' && steps.length > 1) {
                  event.preventDefault()
                  remove(index)
                }
              }}
              onPaste={(event) => {
                const lines = splitLines(event.clipboardData.getData('text/plain'))
                if (lines.length < 2) return
                event.preventDefault()
                if (step.title.trim()) return insertAfter(index, lines)
                const added = lines.map((line) => newStep(line))
                focus.current = added[added.length - 1]?.key ?? null
                onChange([...steps.slice(0, index), ...added, ...steps.slice(index + 1)])
              }}
            />
            <IconButton id={`btn-remove-step-${index}`} label="Bỏ việc con này" onClick={() => remove(index)}>
              <X />
            </IconButton>
          </div>
        ))}
      </div>
      <Button id="btn-add-step-line" variant="quiet" className="mt-1.5" onClick={() => insertAfter(steps.length - 1, [''])}>
        <Plus className="size-4" aria-hidden />
        Thêm việc con
      </Button>
    </Group>
  )
}

function Group({ label, optional, children }: { label: string; optional?: boolean; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-ink-2">
        {label}
        {optional && <span className="font-normal text-ink-3"> (không bắt buộc)</span>}
      </p>
      {children}
    </div>
  )
}

/** One title per line, without bullets and checkboxes from where it was copied. */
function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]\s+)?(?:\[[ xX]?\]\s*)?/, '').trim().slice(0, 200))
    .filter((line) => line.length > 0)
}

/**
 * Type, Enter, type the next one. Pasting several lines adds one task per
 * line, so a list written elsewhere does not have to be typed again.
 */
export function LineInput({
  id,
  placeholder,
  autoFocus = true,
  onSubmit,
  onClose,
  children,
}: {
  id: string
  placeholder: string
  autoFocus?: boolean
  onSubmit: (titles: string[]) => Promise<boolean>
  onClose?: () => void
  children?: ReactNode
}) {
  const [value, setValue] = useState('')

  async function submit(text: string) {
    const titles = splitLines(text)
    if (titles.length === 0) return
    // Cleared first so the next line can be typed at once; restored on failure.
    setValue('')
    if (!(await onSubmit(titles))) setValue(text)
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void submit(value)
      }}
      className="flex items-center gap-1 rounded border border-dashed border-neutral-line px-2 hover:bg-card
        focus-within:border-solid focus-within:border-accent focus-within:bg-page"
    >
      <Plus className="size-3.5 shrink-0 text-ink-3" aria-hidden />
      <input
        id={id}
        aria-label={placeholder}
        className="bare-field min-h-[30px] min-w-0 flex-1 bg-transparent px-1 placeholder:text-ink-3"
        value={value}
        autoFocus={autoFocus}
        placeholder={placeholder}
        maxLength={200}
        onChange={(event) => setValue(event.target.value)}
        onPaste={(event) => {
          const text = event.clipboardData.getData('text/plain')
          if (!/\n/.test(text.trim())) return
          event.preventDefault()
          void submit(value + text)
        }}
        onKeyDown={(event) => event.key === 'Escape' && onClose?.()}
        onBlur={() => value.trim().length === 0 && onClose?.()}
      />
      {children}
      {value.trim().length > 0 && (
        <Button id={`${id}-submit`} variant="primary" type="submit" className="!min-h-6 !py-0">
          Thêm
        </Button>
      )}
    </form>
  )
}
