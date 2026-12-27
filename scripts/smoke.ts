/**
 * End-to-end smoke test for the main-process half of the application.
 *
 * Runs the real storage layer and the real services against a throwaway vault
 * — no mocks, no fakes, no Electron window. `better-sqlite3` is compiled
 * against Electron's ABI by `electron-builder install-app-deps`, so this must
 * be run through Electron's Node rather than the system one:
 *
 *   npm run smoke
 *   # => ELECTRON_RUN_AS_NODE=1 electron dist/smoke.js
 *
 * It deliberately exercises the paths that are easy to get wrong and
 * impossible to see from a screenshot: migrations, the upgrade from an older
 * vault, the FTS index, weekly repeats and Vietnamese search.
 */

import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { openDatabase } from '../src/storage/database'
import Database from 'better-sqlite3'
import { LATEST_SCHEMA_VERSION, MIGRATIONS } from '../src/storage/migrations'
import { FsNoteStore } from '../src/storage/fs/note-store'
import { SqliteChecklistRepository } from '../src/storage/sqlite/checklist.repository'
import { SqliteDeadlineRepository } from '../src/storage/sqlite/deadline.repository'
import { SqliteNoteRepository } from '../src/storage/sqlite/note.repository'
import { localDay } from '../src/core/domain/checklist'
import { ChecklistService } from '../src/modules/checklist/checklist.service'
import { DeadlineService } from '../src/modules/deadline/deadline.service'
import { NoteService } from '../src/modules/note/note.service'
import { VaultService } from '../src/modules/vault/vault.service'
import { AppError, ErrorCode } from '../src/shared/errors'
import type { UnitOfWork } from '../src/core/ports/repositories'
import { deadlineState } from '../src/shared/deadline'
import { monthDir, resolveInVault } from '../src/storage/fs/vault-path'

let passed = 0

function check(label: string, condition: boolean): void {
  if (!condition) throw new Error(`FAILED: ${label}`)
  passed += 1
  console.log(`  ok  ${label}`)
}

async function expectCode(label: string, code: string, work: () => unknown): Promise<void> {
  try {
    await work()
  } catch (error) {
    check(label, error instanceof AppError && error.code === code)
    return
  }
  throw new Error(`FAILED: ${label} — expected ${code}, nothing was thrown`)
}

async function main(): Promise<void> {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kb-smoke-'))
  console.log(`vault: ${dataDir}\n`)

  // --- wiring, mirroring src/main/container.ts -----------------------------

  const noteStore = new FsNoteStore(dataDir)
  await noteStore.init()

  const { db, fromVersion, toVersion } = openDatabase(path.join(dataDir, 'knowledge.db'))
  check('migrations run on a fresh database', fromVersion === 0 && toVersion === 5)

  const noteRepo = new SqliteNoteRepository(db)
  const checklistRepo = new SqliteChecklistRepository(db)
  const uow: UnitOfWork = { run: (work) => db.transaction(work)() }

  const deadlines = new DeadlineService(new SqliteDeadlineRepository(db), uow)
  const notes = new NoteService(noteRepo, noteStore, uow)
  const checklists = new ChecklistService(checklistRepo, uow)
  const vault = new VaultService(db, dataDir)

  // --- deadlines ----------------------------------------------------------

  console.log('deadlines')

  const [exam] = deadlines.create({
    title: '  Thi   Giải tích 2 ',
    kind: 'exam',
    day: '2026-09-10',
    time: '07:30',
    endTime: '09:00',
    place: ' P.301 ',
  })
  check('deadline title trimmed and collapsed', exam!.title === 'Thi Giải tích 2')
  check('place trimmed, empty note stored as null', exam!.place === 'P.301' && exam!.note === null)
  check('a single deadline has no series', exam!.seriesId === null)

  await expectCode('empty title is rejected', ErrorCode.DEADLINE_TITLE_REQUIRED, () =>
    deadlines.create({ title: ' ', day: '2026-09-10' }),
  )
  await expectCode('an impossible day is rejected', ErrorCode.DEADLINE_DAY_INVALID, () =>
    deadlines.create({ title: 'x', day: '2026-02-30' }),
  )
  await expectCode('an end before the start is rejected', ErrorCode.DEADLINE_TIME_INVALID, () =>
    deadlines.create({ title: 'x', day: '2026-09-10', time: '09:00', endTime: '08:00' }),
  )

  const classes = deadlines.create({
    title: 'Lớp Mạng máy tính',
    kind: 'class',
    day: '2026-12-21',
    time: '13:00',
    repeatUntil: '2027-01-11',
  })
  check(
    'a weekly repeat crosses the year and includes its last day',
    classes.map((c) => c.day).join() === '2026-12-21,2026-12-28,2027-01-04,2027-01-11',
  )
  check('occurrences share a series', new Set(classes.map((c) => c.seriesId)).size === 1)
  await expectCode('a repeat ending before it starts', ErrorCode.DEADLINE_REPEAT_INVALID, () =>
    deadlines.create({ title: 'x', day: '2026-09-10', repeatUntil: '2026-09-01' }),
  )
  await expectCode('a repeat with a mistyped year', ErrorCode.DEADLINE_REPEAT_INVALID, () =>
    deadlines.create({ title: 'x', day: '2026-09-10', repeatUntil: '2036-09-10' }),
  )

  deadlines.create({ title: 'Cả ngày', day: '2026-09-10' })
  check(
    'sorted by day, untimed before timed',
    deadlines.list()[0]!.title === 'Cả ngày' && deadlines.list()[1]!.id === exam!.id,
  )

  const moved = deadlines.update({ id: exam!.id, day: '2026-09-11', done: true })
  check('moving a deadline keeps its time', moved.day === '2026-09-11' && moved.time === '07:30')
  check('ticking records when', moved.doneAt !== null)
  check(
    'clearing the start clears the end',
    deadlines.update({ id: exam!.id, time: null, done: false }).endTime === null,
  )

  const item = { day: '2026-09-10', time: '10:00', endTime: '11:00', doneAt: null }
  const stateAt = (kind: 'class' | 'submit', day: string, now: string) =>
    deadlineState({ ...item, kind }, day, now)
  check('an event under way is still today', stateAt('class', '2026-09-10', '10:30') === 'today')
  check('a finished event is past, not late', stateAt('class', '2026-09-10', '11:30') === 'past')
  check('an unticked submission is late', stateAt('submit', '2026-09-11', '00:00') === 'overdue')

  check('one occurrence can go alone', deadlines.delete({ id: classes[0]!.id }).deleted === 1)
  check(
    'or with everything after it',
    deadlines.delete({ id: classes[2]!.id, following: true }).deleted === 2 &&
      deadlines.list().some((d) => d.id === classes[1]!.id),
  )
  await expectCode('missing deadline', ErrorCode.DEADLINE_NOT_FOUND, () => deadlines.require('nope'))

  // --- notes ---------------------------------------------------------------

  console.log('\nnotes')

  const noteFile = (note: { relPath: string }) => path.join(dataDir, note.relPath)

  const trick = await notes.create({
    title: '  Ôn tập   Spring Security  ',
    kind: 'trick',
    content: '# Buổi 3\n\nFilter chain và cách đặt thứ tự các filter.\n',
  })
  check('title is trimmed and whitespace collapsed', trick.title === 'Ôn tập Spring Security')

  const trickFile = noteFile(trick)
  check(
    'the note file is named after its title',
    trick.relPath === `${monthDir('notes', trick.createdAt)}/on-tap-spring-security.md`,
  )
  const written = await fs.readFile(trickFile, 'utf8')
  check('note file carries front matter', written.startsWith('---\n') && written.includes("kind: 'trick'"))
  check('note body follows the front matter', written.includes('Filter chain'))

  await expectCode('empty note title is rejected', ErrorCode.NOTE_TITLE_REQUIRED, () =>
    notes.create({ title: '   ' }),
  )

  const second = await notes.create({ title: 'Cách họp nhanh', kind: 'workflow', format: 'text' })
  check('text notes are mirrored as .txt', second.relPath.endsWith('.txt') && (await fileExists(noteFile(second))))

  const pinned = await notes.update({ id: trick.id, pinned: true })
  check('pinning does not count as an edit', pinned.updatedAt === trick.updatedAt)
  check('a pinned note sorts first', notes.list()[0]!.id === trick.id && notes.list()[0]!.pinned)

  check('filtering by kind excludes the others', notes.list({ kind: 'trick' }).length === 1)
  check('search finds a note by body text', notes.list({ query: 'filter' }).length === 1)
  check('note search is diacritic-insensitive', notes.list({ query: 'on tap' }).length === 1)
  check('an unrelated term finds no note', notes.list({ query: 'kubernetes' }).length === 0)

  const renamed = await notes.update({ id: trick.id, title: 'Spring Security — tổng hợp' })
  check('the old note file is gone after a rename', !(await fileExists(trickFile)))
  check('the new note file is written', await fileExists(noteFile(renamed)))
  check('reindexed under the new title', notes.list({ query: 'tổng hợp' }).length === 1)
  check('an omitted field is left alone', renamed.content === trick.content && renamed.pinned)

  await expectCode('missing note', ErrorCode.NOTE_NOT_FOUND, () => notes.get('nope'))
  await notes.delete(renamed.id)
  check('note file gone from the vault', !(await fileExists(noteFile(renamed))))
  check('deleted note is out of the index', notes.list({ query: 'Spring' }).length === 0)
  await notes.delete(second.id)
  check('every note removed', notes.list().length === 0)

  // --- checklists ---------------------------------------------------------------
  //
  // The rules worth proving are the ones no schema constraint can state: one
  // plan per day, a daily plan is never empty, a big task follows its break-down,
  // progress counts leaves, and a task cannot be dragged past a task that
  // outranks it.

  console.log('\nchecklists')

  const today = '2026-09-05'

  const plan = checklists.create({
    kind: 'daily',
    day: today,
    tasks: [
      {
        title: '  Hoàn thiện   API thanh toán  ',
        priority: 'high',
        children: [{ title: 'Viết endpoint' }, { title: 'Viết test' }],
      },
      { title: 'Review PR của team', priority: 'normal' },
      { title: 'Chuẩn bị slide demo', priority: 'high' },
    ],
  })

  check('daily checklist has no title', plan.title === null && plan.day === today)
  check('task title trimmed and collapsed', plan.tasks[0]!.title === 'Hoàn thiện API thanh toán')
  check('three top-level tasks', plan.tasks.length === 3)
  check(
    'high priority sorts above normal',
    plan.tasks[0]!.priority === 'high' &&
      plan.tasks[1]!.priority === 'high' &&
      plan.tasks[2]!.priority === 'normal',
  )
  check('sub-tasks carry no priority of their own', plan.tasks[0]!.children[0]!.priority === null)
  check(
    'progress counts leaves, not parents',
    plan.progress.total === 4 && plan.progress.done === 0 && plan.progress.percent === 0,
  )

  await expectCode('a second plan for the same day is refused', ErrorCode.CHECKLIST_DAY_TAKEN, () =>
    checklists.create({ kind: 'daily', day: today, tasks: [{ title: 'Việc khác' }] }),
  )
  await expectCode('an empty checklist is refused', ErrorCode.CHECKLIST_EMPTY, () =>
    checklists.create({ kind: 'daily', day: '2026-09-06', tasks: [] }),
  )
  await expectCode('a daily checklist may not carry a title', ErrorCode.CHECKLIST_TITLE_NOT_ALLOWED, () =>
    checklists.create({
      kind: 'daily',
      day: '2026-09-06',
      title: 'Không hợp lệ',
      tasks: [{ title: 'Việc' }],
    }),
  )
  await expectCode('a module checklist needs a title', ErrorCode.CHECKLIST_TITLE_REQUIRED, () =>
    checklists.create({ kind: 'module', tasks: [{ title: 'Việc' }] }),
  )
  await expectCode('a nonsense date is refused', ErrorCode.CHECKLIST_DAY_INVALID, () =>
    checklists.create({ kind: 'daily', day: '2026-02-31', tasks: [{ title: 'Việc' }] }),
  )

  // Ticking the break-down drives the big task, one sub-task at a time.
  const bigTask = plan.tasks[0]!
  const afterFirst = checklists.updateTask({ id: bigTask.children[0]!.id, status: 'done' })
  check(
    'a partly finished break-down puts its parent in progress',
    afterFirst.tasks[0]!.status === 'doing',
  )
  check('progress follows the leaves', afterFirst.progress.done === 1)

  const afterSecond = checklists.updateTask({ id: bigTask.children[1]!.id, status: 'done' })
  check('a finished break-down finishes its parent', afterSecond.tasks[0]!.status === 'done')
  check('the parent records when it finished', afterSecond.tasks[0]!.doneAt !== null)

  // ...and ticking the big task carries the break-down with it.
  const untick = checklists.updateTask({ id: bigTask.id, status: 'todo' })
  check(
    'un-ticking a big task un-ticks its whole break-down',
    untick.tasks[0]!.children.every((child) => child.status === 'todo'),
  )
  const retick = checklists.updateTask({ id: bigTask.id, status: 'done' })
  check(
    'ticking a big task ticks its whole break-down',
    retick.tasks[0]!.children.every((child) => child.status === 'done'),
  )
  check('two of four leaves are done', retick.progress.done === 2 && retick.progress.percent === 50)

  // Reordering: within a group yes, across groups no.
  const [firstHigh, secondHigh, onlyNormal] = retick.tasks as [
    (typeof retick.tasks)[number],
    (typeof retick.tasks)[number],
    (typeof retick.tasks)[number],
  ]

  const reordered = checklists.moveTask({
    id: secondHigh.id,
    targetId: firstHigh.id,
    position: 'before',
  })
  check('a task can be reordered within its group', reordered.tasks[0]!.id === secondHigh.id)
  check('the group itself does not move', reordered.tasks[2]!.id === onlyNormal.id)

  await expectCode(
    'a task cannot be dragged past a higher priority',
    ErrorCode.CHECKLIST_TASK_PRIORITY_MISMATCH,
    () => checklists.moveTask({ id: onlyNormal.id, targetId: firstHigh.id, position: 'before' }),
  )

  // Re-ranking is how a task changes group, and it lands at the end of the one
  // it arrives in.
  const promoted = checklists.updateTask({ id: onlyNormal.id, priority: 'high' })
  check('a re-ranked task joins its new group', promoted.tasks[2]!.id === onlyNormal.id)
  check('every task is now high priority', promoted.tasks.every((t) => t.priority === 'high'))

  // Adding, and the one-level nesting rule.
  const withExtra = checklists.addTask({
    checklistId: plan.id,
    title: 'Việc thêm buổi chiều',
    priority: 'normal',
  })
  check('a task can be added to an existing plan', withExtra.tasks.length === 4)

  const added = withExtra.tasks.find((t) => t.title === 'Việc thêm buổi chiều')!
  const withChild = checklists.addTask({
    checklistId: plan.id,
    parentId: added.id,
    title: 'Bước 1',
  })
  check(
    'a sub-task can be added under a task',
    withChild.tasks.find((t) => t.id === added.id)!.children.length === 1,
  )

  const grandchildParent = withChild.tasks.find((t) => t.id === added.id)!.children[0]!
  await expectCode(
    'a sub-task cannot own sub-tasks',
    ErrorCode.CHECKLIST_TASK_NESTING_TOO_DEEP,
    () => checklists.addTask({ checklistId: plan.id, parentId: grandchildParent.id, title: 'Sâu' }),
  )

  // Deleting down to nothing is the empty checklist by another route.
  const solo = checklists.create({
    kind: 'daily',
    day: '2026-09-07',
    tasks: [{ title: 'Việc duy nhất' }],
  })

  const emptied = checklists.create({ kind: 'daily', day: '2026-09-08', tasks: [{ title: 'Một' }] })
  check(
    'deleting the last task of a day deletes the plan',
    checklists.deleteTask(emptied.tasks[0]!.id) === null && checklists.findByDay('2026-09-08') === null,
  )

  // Carrying unfinished work forward.
  const old = checklists.create({
    kind: 'daily',
    day: '2026-08-01',
    tasks: [
      { title: 'Đã xong', status: 'done' },
      { title: 'Dở dang', priority: 'high', children: [{ title: 'a', status: 'done' }, { title: 'b' }] },
      { title: 'Trùng tên' },
    ],
  })
  const next = checklists.create({ kind: 'daily', day: '2026-08-02', tasks: [{ title: 'trùng tên' }] })
  const carried = checklists.carryOver({ fromId: old.id, toDay: '2026-08-02' })
  check('only unfinished, new tasks are carried', carried.tasks.length === 2)
  check(
    'a carried task keeps its priority and open steps',
    carried.tasks[0]!.priority === 'high' &&
      carried.tasks[0]!.children.map((c) => c.title).join() === 'b',
  )
  check('carrying twice adds nothing', checklists.carryOver({ fromId: old.id, toDay: '2026-08-02' }).tasks.length === 2)
  check('the old day is left as it was', checklists.get(old.id).progress.done === old.progress.done)
  await expectCode('work cannot be carried backwards', ErrorCode.CHECKLIST_DAY_INVALID, () =>
    checklists.carryOver({ fromId: next.id, toDay: '2026-08-01' }),
  )
  const fresh3 = checklists.carryOver({ fromId: old.id, toDay: '2026-08-03' })
  check('carrying into an empty day creates its plan', fresh3.tasks.length === 2)
  for (const id of [old.id, next.id, fresh3.id]) checklists.delete(id)

  const empty = checklists.create({ kind: 'module', title: 'Module trống', tasks: [] })
  check('a module may start empty', empty.tasks.length === 0 && empty.progress.percent === 0)
  const one = checklists.addTask({ checklistId: empty.id, title: 'x' })
  check('and be emptied again', checklists.deleteTask(one.tasks[0]!.id)?.tasks.length === 0)
  checklists.delete(empty.id)

  // Module plans: the Eisenhower matrix orders them instead.
  const module = checklists.create({
    kind: 'module',
    title: 'Module thanh toán — giai đoạn 1',
    description: 'Bốn mươi đầu việc trong hai tháng.',
    dueAt: '2026-11-05T17:00:00+07:00',
    tasks: [
      { title: 'Dọn log thừa', quadrant: 'eliminate' },
      { title: 'Sửa lỗi cổng thanh toán', quadrant: 'do' },
      { title: 'Nhờ QA test hồi quy', quadrant: 'delegate' },
      { title: 'Thiết kế lại luồng hoàn tiền', quadrant: 'schedule' },
    ],
  })

  check('module checklist carries a title and no day', module.title !== null && module.day === null)
  check('the deadline is stored as UTC', module.dueAt === '2026-11-05T10:00:00.000Z')
  check(
    'tasks sort by the Eisenhower matrix',
    module.tasks.map((t) => t.quadrant).join(',') === 'do,schedule,delegate,eliminate',
  )
  check('module tasks carry no daily priority', module.tasks.every((t) => t.priority === null))

  await expectCode(
    'quadrants cannot be reordered past each other',
    ErrorCode.CHECKLIST_TASK_PRIORITY_MISMATCH,
    () =>
      checklists.moveTask({
        id: module.tasks[3]!.id,
        targetId: module.tasks[0]!.id,
        position: 'before',
      }),
  )

  // Module tasks with a deadline show up on the daily list.
  let clock = '2026-12-27'
  const dated = new ChecklistService(checklistRepo, uow, () => clock)
  const titles = (day: string) => dated.linked(day).map((t) => t.title).join()
  const sprint = dated.create({
    kind: 'module',
    title: 'Sprint',
    tasks: [
      { title: 'BUG-1', quadrant: 'do', dueAt: new Date(2026, 11, 29, 23, 59).toISOString() },
      { title: 'BUG-2', dueAt: new Date(2026, 11, 28, 23, 59).toISOString(), children: [{ title: 'a' }, { title: 'b' }] },
      { title: 'Không hạn' },
    ],
  })
  const [bug1, bug2] = ['BUG-1', 'BUG-2'].map((t) => sprint.tasks.find((n) => n.title === t)!)
  const mine = (day: string) => dated.linked(day).filter((t) => t.module?.id === sprint.id)
  check('dated module tasks are on today, nearest deadline first', mine(clock).map((t) => t.title).join() === 'BUG-2,BUG-1')
  check('a module deadline covers its undated tasks', titles(clock).includes('Sửa lỗi cổng thanh toán'))
  check('they are not on tomorrow yet', titles('2026-12-28') === '')
  clock = '2026-12-28'
  check('unfinished work moves to the next day', mine('2026-12-28').length === 2 && titles('2026-12-27') === '')
  dated.updateTask({ id: bug1!.id, status: 'done' })
  dated.updateTask({ id: bug2!.children[0]!.id, status: 'done' })
  const doneAt = localDay(new Date())
  clock = '2027-02-01'
  check(
    'finished work stays on the day it was finished',
    mine(doneAt).map((t) => `${t.title}:${t.children.length}:${t.status}`).sort().join() === 'BUG-1:0:done,BUG-2:1:done',
  )
  check('what is left keeps moving', mine(clock).map((t) => t.children.map((c) => c.title).join()).join() === 'b')
  check('ticking it anywhere is ticking it in the module', dated.get(sprint.id).progress.done === 2)
  const doneDay = dated.stats({ from: doneAt, to: doneAt }).daily
  check('the day it was finished counts it', doneDay.taskDone === 2 && doneDay.taskTotal === 2)
  dated.updateTask({ id: bug1!.id, status: 'todo' })
  check('un-ticking brings it back to today', mine(clock).some((t) => t.title === 'BUG-1'))
  dated.delete(sprint.id)

  // The dashboard's numbers.
  const stats = checklists.stats({ from: '2026-09-01', to: '2026-09-30' })
  check('both daily plans of the month are counted', stats.daily.checklistCount === 2)
  check('the day breakdown is ordered', stats.daily.days[0]!.day === today)
  check(
    'the daily tally sums every leaf',
    stats.daily.taskTotal === 6 && stats.daily.taskDone === 2,
  )
  check('module plans are counted regardless of the range', stats.module.checklistCount === 1)
  check('module progress starts at zero', stats.module.percent === 0)

  const narrowed = checklists.stats({ from: '2026-09-06', to: '2026-09-06' })
  check('a narrower range excludes the other day', narrowed.daily.checklistCount === 0)
  check('module plans survive a narrow range', narrowed.module.checklistCount === 1)

  await expectCode('a backwards range is refused', ErrorCode.CHECKLIST_DAY_INVALID, () =>
    checklists.stats({ from: '2026-09-30', to: '2026-09-01' }),
  )

  check('the plan for a day can be looked up by date', checklists.findByDay(today)?.id === plan.id)
  check('a day with no plan reports none', checklists.findByDay('2026-09-20') === null)

  // Deleting the plan takes its tasks with it.
  checklists.delete(module.id)
  check('module checklist gone', checklists.list({ kind: 'module' }).length === 0)
  check(
    'its tasks cascaded',
    (db.prepare('SELECT COUNT(*) AS n FROM checklist_tasks WHERE checklist_id = ?')
      .get(module.id) as { n: number }).n === 0,
  )

  checklists.delete(plan.id)
  checklists.delete(solo.id)
  check('every checklist removed', checklists.count() === 0)

  await expectCode('missing checklist', ErrorCode.CHECKLIST_NOT_FOUND, () => checklists.get('nope'))
  await expectCode('missing task', ErrorCode.CHECKLIST_TASK_NOT_FOUND, () =>
    checklists.deleteTask('nope'),
  )

  await expectCode('path traversal refused', ErrorCode.VAULT_PATH_ESCAPE, () =>
    resolveInVault(dataDir, '../../../etc/passwd'),
  )

  // --- upgrading a 0.2 vault ----------------------------------------------

  console.log('\nupgrade from v4')

  const oldDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kb-v4-'))
  const oldPath = path.join(oldDir, 'knowledge.db')
  const v4 = new Database(oldPath)
  for (const migration of MIGRATIONS.filter((m) => m.version <= 4)) v4.exec(migration.sql)
  v4.pragma('user_version = 4')
  const stamp = '2026-08-01T00:00:00.000Z'
  const dueAt = new Date(2026, 8, 1, 17, 30).toISOString()
  v4.exec(`
    INSERT INTO notes (id,title,kind,format,content,due_at,done_at,created_at,updated_at,rel_path) VALUES
      ('n1','Mẹo git','snippet','markdown','thân bài',NULL,NULL,'${stamp}','${stamp}','notes/a.md'),
      ('n2','Nộp bài','deadline','text','bản in','${dueAt}',NULL,'${stamp}','${stamp}',''),
      ('n3','Họp','meeting','text','','${dueAt}','${stamp}','${stamp}','${stamp}','');
    INSERT INTO notes_fts VALUES ('n1','Mẹo git','thân bài');
    INSERT INTO categories VALUES ('c','AI','ai',NULL,'#fff','Folder',0,'${stamp}','${stamp}');
    INSERT INTO items VALUES ('i','c','Tài liệu',NULL,'${stamp}','${stamp}');
    INSERT INTO assets VALUES ('a','i','x.pdf','pdf','application/pdf',1,'assets/x.pdf','',0,'${stamp}');
    INSERT INTO checklists VALUES ('d','daily','2026-08-01',NULL,NULL,NULL,'${stamp}','${stamp}');
  `)
  v4.close()

  const upgraded = openDatabase(oldPath)
  const oldNotes = new SqliteNoteRepository(upgraded.db)
  const oldDeadlines = new SqliteDeadlineRepository(upgraded.db).list()
  check('no note is lost', oldNotes.count() === 3)
  check(
    'a note keeps its body, file and place in the index',
    oldNotes.findById('n1')?.content === 'thân bài' &&
      oldNotes.findById('n1')?.relPath === 'notes/a.md' &&
      oldNotes.list(undefined, 'than bai', 10).length === 1,
  )
  check('old kinds map onto new ones', oldNotes.findById('n1')?.kind === 'trick' && oldNotes.findById('n2')?.kind === 'other')
  check(
    'dated notes become deadlines at the same local time',
    oldDeadlines.length === 2 && oldDeadlines.every((d) => d.day === '2026-09-01' && d.time === '17:30'),
  )
  check('a finished one stays finished', oldDeadlines.find((d) => d.kind === 'meeting')?.doneAt === stamp)
  check('checklists untouched', new SqliteChecklistRepository(upgraded.db).findById('d') !== null)
  check('old documents are still counted', new VaultService(upgraded.db, oldDir).info().legacyFileCount === 1)
  upgraded.db.close()

  const backup = new Database(`${oldPath}.bak-v4`, { readonly: true })
  check(
    'the v4 vault was backed up first',
    backup.pragma('user_version', { simple: true }) === 4 &&
      (backup.prepare('SELECT COUNT(*) AS n FROM notes').get() as { n: number }).n === 3,
  )
  backup.close()
  await fs.rm(oldDir, { recursive: true, force: true })

  // --- a vault from the future --------------------------------------------
  //
  // The guard has to live in the *older* application to be worth anything, so
  // it is tested the only way it can happen in the wild: a database whose
  // user_version is ahead of what this build knows.

  console.log('\nschema guard')

  const futureDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kb-future-'))
  const futurePath = path.join(futureDir, 'knowledge.db')

  const fresh = openDatabase(futurePath)
  check('a fresh vault opens at the current version', fresh.toVersion === LATEST_SCHEMA_VERSION)

  // Pretend a newer build has been here. Done through the open handle rather
  // than by reopening, because reopening is the thing under test.
  fresh.db.pragma('user_version = 99')
  fresh.db.close()

  await expectCode('a vault from a newer version is refused', ErrorCode.VAULT_TOO_NEW, () =>
    openDatabase(futurePath),
  )

  await fs.rm(futureDir, { recursive: true, force: true })

  // --- vault info ---------------------------------------------------------------

  const info = vault.info()
  check('vault reports its location', info.dataDir === dataDir && info.legacyFileCount === 0)
  check('schema version reported', info.schemaVersion === 5)

  db.close()
  await fs.rm(dataDir, { recursive: true, force: true })

  console.log(`\n${passed} checks passed`)
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p)
    return true
  } catch {
    return false
  }
}

main().catch((error) => {
  console.error(`\n${String(error?.message ?? error)}`)
  assert.fail(String(error))
})
