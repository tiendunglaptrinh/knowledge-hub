/**
 * Boots the real application against a throwaway vault, drives it through its
 * element ids, asserts what each step did, and writes PNGs.
 *
 *   npm run shots            # writes to ./shots
 *   SHOT_DIR=/tmp/x npm run shots
 *
 * scripts/smoke.ts proves the services behave; this proves the window does.
 * Requires a display — under WSL that is WSLg. If ELECTRON_RUN_AS_NODE is set
 * in the shell, run it under `env -u ELECTRON_RUN_AS_NODE`.
 */

import { app, BrowserWindow } from 'electron'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { createContainer, type Container } from '../src/main/container'
import { registerIpcHandlers } from '../src/main/ipc/register'
import { installAppProtocol, registerAppScheme, RENDERER_ORIGIN } from '../src/main/protocol'

registerAppScheme()
// As in main.ts.
app.commandLine.appendSwitch('lang', 'vi')

const OUT_DIR = process.env.SHOT_DIR ?? path.join(process.cwd(), 'shots')
/** `http://localhost:3100` captures the dev server instead of the export. */
const TARGET_URL = process.env.SHOT_URL ?? `${RENDERER_ORIGIN}/index.html`

let window: BrowserWindow

async function main(): Promise<void> {
  // Its own profile: preferences must start from the defaults every run, and
  // must not leak into an installed copy.
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'kb-shots-profile-'))
  app.setPath('userData', profile)
  await app.whenReady()

  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kb-shots-'))
  await fs.mkdir(OUT_DIR, { recursive: true })

  const container = await createContainer({
    isDev: false,
    dataDir,
    databasePath: path.join(dataDir, 'knowledge.db'),
    devServerUrl: '',
    logLevel: 'warn',
  })
  await seed(container)

  installAppProtocol(path.join(process.cwd(), 'renderer', 'out'))
  registerIpcHandlers(container)

  window = new BrowserWindow({
    width: 1360,
    height: 880,
    // Visible: a hidden window throttles style recalculation, and the capture
    // can then lag behind the DOM.
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'main', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  })
  const consoleErrors: string[] = []
  window.webContents.on('console-message', (_event, level, message) => {
    console.log(`  [renderer:${level}] ${message}`)
    if (level >= 3) consoleErrors.push(message)
  })
  await window.loadURL(TARGET_URL)
  await until(`!!document.querySelector('#input-new-task')`)

  // ------------------------------------------------------ today's checklist

  await until(`document.querySelector('#btn-carry-over')`)
  await shoot('01-checklist-day.png')

  await click('#btn-carry-over')
  await until(`document.body.innerText.includes('Dọn nhánh git đã merge')`)
  await until(`!document.querySelector('#btn-carry-over')`)

  await type('#input-new-task', 'Mua giấy in')
  await click('#input-new-task-submit')
  await until(`document.body.innerText.includes('Mua giấy in')`)
  assert.equal(await js(`document.querySelector('#input-new-task').value`), '', 'field cleared')

  // Pasting a list adds one task per line, without its bullets.
  await js(`(() => {
    const data = new DataTransfer(); data.setData('text/plain', '- Dòng một\\n- [ ] Dòng hai')
    document.querySelector('#input-new-task').dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  })()`)
  await until(`[...document.querySelectorAll('[id^=btn-edit-task-]')].some(b => b.textContent === 'Dòng hai')`)

  const paper = await idOfTask('Mua giấy in')
  await click(`#tick-${paper}`)
  await until(`document.querySelector('#tick-${paper}').getAttribute('aria-checked') === 'true'`)

  await until(`document.querySelector('#column-done #task-${paper}')`)

  // Dropping a card on a column gives it that status.
  const line = await idOfTask('Dòng một')
  await drag(line, '#column-done')
  await until(`document.querySelector('#column-done #task-${line}')`)
  await drag(line, '#column-todo')
  await until(`document.querySelector('#column-todo #task-${line}')`)

  // So does dropping a sub-task, which leaves its siblings where they were.
  const step = await idOfTask('Viết phần chuẩn hoá')
  await drag(step, '#column-done')
  await until(`document.querySelector('#column-done [id^=partial-] #task-${step}')`)
  assert.equal(
    await js(`!!document.querySelector('#column-todo #task-${await idOfTask('Soát lỗi chính tả')}')`),
    true,
    'the other sub-task stays',
  )

  // Dropping a card on another of its column takes over its priority.
  await drag(line, `#task-${await idOfTask('Hoàn thiện báo cáo môn CSDL')}`)
  await until(`document.querySelector('#btn-star-${line}').getAttribute('aria-pressed') === 'true'`)

  await click(`#btn-edit-task-${paper}`)
  await until(`document.querySelector('#edit-title-${paper}')`)
  await shoot('02-checklist-edit-task.png')
  await click(`#btn-cancel-task-${paper}`)

  // A module task with a deadline is on today's list, and is the same task.
  const subnet = await idOfTask('Hỏi lại thầy phần chia subnet')
  assert.equal(await js(`!!document.querySelector('#btn-delete-task-${subnet}')`), false, 'deleted from its module only')
  await click(`#tick-${subnet}`)
  await until(`document.querySelector('#column-done #task-${subnet}')`)
  await click(`#btn-open-module-${subnet}`)
  await until(`document.querySelector('#module-heading') && document.querySelector('#column-done #task-${subnet}')`)
  await click(`#tick-${subnet}`)
  await until(`document.querySelector('#column-todo #task-${subnet}')`)
  await click('#tab-checklist-day')
  await until(`document.querySelector('#day-progress') && document.querySelector('#column-todo #task-${subnet}')`)

  // Priority first, then the nearer deadline; no deadline comes last.
  assert.deepEqual(
    await js(`[...document.querySelectorAll('#column-todo > div > ul > li > .group [id^=btn-edit-task-]')].map(b => b.textContent)`),
    ['Hỏi lại thầy phần chia subnet', 'Làm lại đề giữa kỳ', 'Dòng một', 'Hoàn thiện báo cáo môn CSDL', 'Viết tờ A4 công thức',
      'Gửi email xin lịch bảo vệ', 'Dọn nhánh git đã merge', 'Dòng hai'],
  )

  // A task and its sub-tasks, added in one form.
  await click('#btn-add-task')
  await type('#edit-title-new', 'Chuẩn bị thuyết trình')
  await type('#step-0', 'Làm slide')
  await js(`document.querySelector('#step-0').dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`)
  await until(`document.activeElement.id === 'step-1'`)
  await type('#step-1', 'Tập nói 10 phút')
  await shoot('02-checklist-add-task.png')
  await click('#btn-save-another')
  await until(`document.querySelector('#modal-task [role=status]')`)
  assert.equal(await js(`document.querySelector('#edit-title-new').value`), '', 'ready for the next')
  await click('#btn-cancel-task-new')
  const talk = await idOfTask('Chuẩn bị thuyết trình')
  assert.equal(await js(`document.querySelectorAll('#task-${talk} li').length`), 2, 'both sub-tasks added')

  // Editing keeps, renames, adds and drops sub-tasks.
  await click(`#btn-edit-task-${talk}`)
  await type('#step-0', 'Làm slide 12 trang')
  await click('#btn-remove-step-1')
  await until(`!document.querySelector('#step-2')`)
  await type('#step-1', 'Tập nói với bạn')
  await click(`#btn-save-task-${talk}`)
  await until(`!document.querySelector('#modal-task')`)
  assert.deepEqual(
    await js(`[...document.querySelectorAll('#task-${talk} li [id^=btn-edit-task-]')].map(b => b.textContent)`),
    ['Làm slide 12 trang', 'Tập nói với bạn'],
  )

  await click('#layout-list')
  await until(`!document.querySelector('#column-todo') && document.querySelector('#task-${talk}')`)
  await shoot('02-checklist-list.png')
  // The status label in a row is the control that changes it.
  const setStatus = (id: string, status: string) =>
    js(`(() => { const s = document.querySelector('#status-${id}'); s.value = '${status}';
      s.dispatchEvent(new Event('change', { bubbles: true })) })()`)
  const slides = await idOfTask('Làm slide 12 trang')
  await setStatus(slides, 'done')
  await until(`document.querySelector('#status-${talk}').value === 'doing'`)
  await setStatus(slides, 'todo')
  await until(`document.querySelector('#status-${talk}').value === 'todo'`)
  await click('#layout-board')

  // The first task of an empty day creates its plan; deleting it removes it.
  await click('#btn-next-week')
  await until(`document.body.innerText.includes('Chưa có việc nào')`)
  await type('#input-new-task', 'Việc duy nhất')
  await click('#input-new-task-submit')
  await until(`document.querySelector('#day-progress')?.textContent === 'Xong 0/1'`)
  await click(`#btn-delete-task-${await idOfTask('Việc duy nhất')}`)
  await until(`document.body.innerText.includes('Chưa có việc nào')`)

  // --------------------------------------------------------------- modules

  await click('#tab-checklist-module')
  await until(`document.querySelector('[id^=module-]')`)
  await shoot('03-module-list.png')
  await type('#module-title', 'Đồ án tốt nghiệp')
  await click('#btn-create-module')
  await until(`document.querySelector('#module-heading')?.textContent === 'Đồ án tốt nghiệp'`)
  await click('#btn-back-to-modules')
  await js(`[...document.querySelectorAll('button[id^=module-]')].find(b => b.textContent.includes('Ôn thi')).click()`)
  await until(`document.querySelector('#column-todo')`)
  await shoot('04-module-board.png')
  await click('#layout-list')
  await until(`document.querySelector('#quadrant-do')`)
  await shoot('04-module-groups.png')
  await click('#layout-board')

  // ------------------------------------------------------------- deadlines

  await click('#nav-deadlines')
  await until(`document.querySelector('[id^=deadline-]')`)
  await shoot('05-deadlines.png')

  await click('#btn-add-deadline')
  await until(`document.querySelector('#modal-deadline')?.open`)
  assert.equal(await js(`document.activeElement.id`), 'deadline-title', 'dialog focuses its first field')
  await click('#btn-save-deadline')
  await until(`document.querySelector('#modal-deadline [role=alert]')`)
  await type('#deadline-title', 'Họp nhóm đồ án')
  await click('#deadline-kind-meeting')
  await type('#deadline-time', '20:00')
  await shoot('06-deadline-dialog.png')
  await click('#btn-save-deadline')
  await until(`!document.querySelector('#modal-deadline')`)
  await until(`document.body.innerText.includes('Họp nhóm đồ án')`)

  // ----------------------------------------------------------------- notes

  await click('#nav-notes')
  await until(`document.querySelector('button[id^=note-]')`)
  await js(`[...document.querySelectorAll('button[id^=note-]')].find(b => b.textContent.includes('tích phân')).click()`)
  await until(`document.querySelector('#note-reader')`)
  await shoot('07-notes-read.png')

  await click('#btn-add-note')
  await until(`document.querySelector('#note-title')?.value === 'Ghi chú mới'`)
  await type('#note-title', 'Cách đọc đề')
  await type('#note-content', 'Đọc câu hỏi trước, rồi mới đọc đoạn văn.')
  // Left before the autosave timer fires: leaving must save.
  await click('#nav-stats')
  await until(`document.querySelector('#stats-summary')`)
  await shoot('08-stats-month.png')
  const saved = container.notes.list({ query: 'đoạn văn' })
  assert.equal(saved[0]?.title, 'Cách đọc đề', 'an unsaved note is saved on leaving')

  await click('#stats-by-month')
  await until(`document.querySelector('#stats-period').textContent.startsWith('Năm')`)
  await until(`document.querySelector('[id^=stats-bar-]:not([disabled])')`)
  await shoot('09-stats-year.png')

  // -------------------------------------------------- settings, light, narrow

  await click('#nav-settings')
  await until(`document.querySelector('#settings-data-dir')`)
  await click('#theme-light')
  await shoot('10-settings-light.png')
  await click('#nav-deadlines')
  await until(`document.querySelector('[id^=deadline-]')`)
  await shoot('11-deadlines-light.png')
  await click('#btn-today')
  await until(`document.querySelector('#input-new-task')`)
  await shoot('12-checklist-light.png')

  window.setSize(960, 640)
  for (const view of ['checklists', 'deadlines', 'notes', 'stats']) {
    await click(`#nav-${view}`)
    await sleep(500)
    const overflow = await js(
      `[...document.querySelectorAll('main, main *')].filter(e => e.scrollWidth > e.clientWidth + 1
        && getComputedStyle(e).overflowX === 'auto').map(e => e.className)`,
    )
    assert.deepEqual(overflow, [], `${view} scrolls sideways at the minimum window size`)
    await shoot(`13-narrow-${view}.png`)
  }

  assert.deepEqual(consoleErrors, [], 'no renderer errors')
  container.dispose()
  await fs.rm(dataDir, { recursive: true, force: true })
  console.log('all UI checks passed')
  app.exit(0)
}

async function seed({ checklists, deadlines, notes }: Container): Promise<void> {
  const day = (offset: number): string => {
    const when = new Date()
    when.setDate(when.getDate() + offset)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`
  }

  for (let offset = -75; offset < -1; offset += 1) {
    if (offset % 7 === 0 || offset % 5 === 0) continue
    const total = 3 + (Math.abs(offset * 7) % 6)
    const done = Math.min(total, Math.abs(offset * 5) % 8)
    checklists.create({
      kind: 'daily',
      day: day(offset),
      tasks: Array.from({ length: total }, (_, i) => ({
        title: `Việc ${i + 1}`,
        status: i < done ? ('done' as const) : ('todo' as const),
      })),
    })
  }
  checklists.create({
    kind: 'daily',
    day: day(-1),
    tasks: [{ title: 'Trả sách thư viện', status: 'done' }, { title: 'Dọn nhánh git đã merge' }],
  })
  checklists.create({
    kind: 'daily',
    day: day(0),
    tasks: [
      {
        title: 'Hoàn thiện báo cáo môn CSDL',
        priority: 'high',
        children: [
          { title: 'Vẽ lại sơ đồ ERD', status: 'done' },
          { title: 'Viết phần chuẩn hoá' },
          { title: 'Soát lỗi chính tả' },
        ],
      },
      { title: 'Đọc chương 4 Mạng máy tính', status: 'done' },
      { title: 'Gửi email xin lịch bảo vệ', description: 'Gửi trước giờ trưa cho kịp thầy trả lời.' },
    ],
  })
  checklists.create({
    kind: 'module',
    title: 'Ôn thi Mạng máy tính',
    description: 'Thi trắc nghiệm 60 câu, được mang một tờ A4 viết tay.',
    dueAt: new Date(Date.now() + 9 * 86_400_000).toISOString(),
    tasks: [
      {
        title: 'Làm lại đề giữa kỳ',
        quadrant: 'do',
        children: [{ title: 'Phần định tuyến', status: 'done' }, { title: 'Phần TCP' }],
      },
      {
        title: 'Hỏi lại thầy phần chia subnet',
        quadrant: 'do',
        dueAt: new Date(new Date().setHours(23, 59, 0, 0) + 86_400_000).toISOString(),
      },
      { title: 'Viết tờ A4 công thức', quadrant: 'schedule' },
      { title: 'Đọc thêm về HTTP/3', quadrant: 'eliminate', status: 'done' },
    ],
  })

  deadlines.create({ title: 'Nộp bài tập lớn Hệ điều hành', kind: 'submit', day: day(-2), time: '23:59' })
  deadlines.create({ title: 'Gặp thầy hướng dẫn', kind: 'meeting', day: day(0), time: '23:00', endTime: '23:45', place: 'P.502 nhà B1' })
  deadlines.create({ title: 'Nộp báo cáo CSDL', kind: 'submit', day: day(0) })
  deadlines.create({ title: 'Thi Mạng máy tính', kind: 'exam', day: day(9), time: '07:30', endTime: '09:00', place: 'P.301', note: 'Mang thẻ sinh viên và một tờ A4 viết tay.' })
  deadlines.create({ title: 'Lớp Tiếng Anh giao tiếp', kind: 'class', day: day(3), time: '18:00', endTime: '19:30', place: 'https://meet.example.com/abc', repeatUntil: day(60) })

  const trick = await notes.create({
    title: 'Trick tính tích phân từng phần',
    kind: 'trick',
    content: [
      'Chọn **u** theo thứ tự: *lô, đa, lượng, mũ*.',
      '',
      '## Khi nào dùng bảng',
      '',
      '- Đa thức nhân với mũ hoặc lượng giác',
      '- Bậc đa thức từ 2 trở lên',
      '',
      '```',
      '∫ u dv = uv − ∫ v du',
      '```',
      '',
      '> Lặp lại đúng biểu thức ban đầu thì chuyển vế, đừng tính tiếp.',
    ].join('\n'),
  })
  await notes.update({ id: trick.id, pinned: true })
  await notes.create({ title: 'Hướng làm bài đọc hiểu IELTS', kind: 'method', content: 'Đọc câu hỏi trước, gạch từ khoá.' })
  await notes.create({ title: 'Họp không quá 25 phút', kind: 'workflow', content: 'Gửi trước ba câu hỏi cần chốt.' })
}

// ---------------------------------------------------------------------------

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const js = (code: string): Promise<any> => window.webContents.executeJavaScript(code)

async function until(condition: string): Promise<void> {
  for (let i = 0; i < 80; i += 1) {
    if (await js(`!!(${condition})`)) return
    await sleep(100)
  }
  await shoot('failed.png')
  throw new Error(`timed out waiting for: ${condition}`)
}

async function click(selector: string): Promise<void> {
  await until(`document.querySelector(${JSON.stringify(selector)})`)
  await js(`document.querySelector(${JSON.stringify(selector)}).click()`)
}

/** React caches a field's value on the node, so the native setter is needed. */
async function type(selector: string, value: string): Promise<void> {
  await until(`document.querySelector(${JSON.stringify(selector)})`)
  await js(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement
    Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, ${JSON.stringify(value)})
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
}

const idOfTask = (title: string): Promise<string> =>
  js(`[...document.querySelectorAll('[id^=btn-edit-task-]')]
    .find((b) => b.textContent === ${JSON.stringify(title)}).id.replace('btn-edit-task-', '')`)

/** Drags a card onto whatever `onto` selects. */
async function drag(from: string, onto: string): Promise<void> {
  const fire = (target: string, name: string) =>
    js(`(() => {
      const el = document.querySelector(${JSON.stringify(target)}), box = el.getBoundingClientRect()
      window.__drag ??= new DataTransfer()
      el.dispatchEvent(new DragEvent('${name}', { bubbles: true, cancelable: true,
        dataTransfer: window.__drag, clientX: box.left + 5, clientY: box.top + 2 }))
    })()`)
  await fire(`#task-${from}`, 'dragstart')
  await sleep(100)
  await fire(onto, 'dragover')
  await sleep(100)
  await fire(onto, 'drop')
}

async function shoot(filename: string): Promise<void> {
  await sleep(450)
  // Whatever can be clicked says so under the pointer, on every screen.
  assert.deepEqual(
    await js(`[...document.querySelectorAll('button, select, summary, a[href]')]
      .filter((el) => !el.disabled && getComputedStyle(el).cursor !== 'pointer').map((el) => el.id || el.outerHTML.slice(0, 80))`),
    [],
    `no pointer cursor in ${filename}`,
  )
  const image = await window.webContents.capturePage()
  await fs.writeFile(path.join(OUT_DIR, filename), image.toPNG())
  console.log(`  wrote ${filename}`)
}

main().catch((error) => {
  console.error(error)
  app.exit(1)
})
