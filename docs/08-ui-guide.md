# 08 · UI guide

The reference is Jira: its layout and conventions, not its brand or assets. The people using this are
pupils, students and office workers, so it must read without technical knowledge. The user-facing
walkthrough is in [10-user-guide.md](10-user-guide.md).

## Rules

- **Every screen starts the same way:** title, main action on the right, tabs underneath.
- **A checklist is a board or a list**, as the user picks. The board has two columns, to do and done;
  tasks and sub-tasks both move by dragging or by checkbox. The list is a table whose
  status column also offers *Đang làm*; on the board that counts as to do.
- **A task and its sub-tasks are entered in one form.**
- **Lists are folding groups of rows** with a coloured label for kind, status and lateness.
- **Details open in a dialog**, with every field labelled.
- **Blue is selected or primary; red is late, high priority or destructive; green is the *Xong*
  label only.**
- **A placeholder names what goes in the field** (*Tên module*), never an invented example.
- **Interface text is Vietnamese**, and names the action: *Thêm deadline*, not *Lưu*.

## Tokens

All in [globals.css](../renderer/src/app/globals.css); dark is the default theme, and is a second set of values under
`html[data-theme='dark']`. Components use the Tailwind names (`bg-page`, `text-ink-2`) and never a
raw colour.

| Token | Use |
|---|---|
| `page`, `desk`, `card`, `tint` | Page; sidebar, columns and groups; what sits on them; hover and neutral labels |
| `line`, `field` | Rules; borders of inputs and checkboxes |
| `ink-1`, `ink-2`, `ink-3` | Text, secondary text, meta or done text |
| `accent`, `alert`, `ok`, each with `-soft` | See the rules above |
| `stripe-<colour>` | The stripe down a board card: priority, or group in a module |
| `done`, `doing`, `medium` | The finished part of a bar; the *Đang làm* label; normal priority |
| `ok-line`, `doing-line`, `neutral-line` | Borders of the status labels |
| `track`, `on-fill` | The undone part of a bar; text on a filled accent or alert |

The typeface is Inter, bundled; nothing is fetched.

## Screens

| Screen | File |
|---|---|
| Sidebar, with today's date | [Sidebar.tsx](../renderer/src/components/Sidebar.tsx) |
| Deadline | [DeadlineScreen.tsx](../renderer/src/components/DeadlineScreen.tsx), [DeadlineDialog.tsx](../renderer/src/components/DeadlineDialog.tsx) |
| Checklist, by day and by module | [ChecklistScreen.tsx](../renderer/src/components/ChecklistScreen.tsx), [TaskList.tsx](../renderer/src/components/TaskList.tsx) |
| Notes | [NotesScreen.tsx](../renderer/src/components/NotesScreen.tsx) |
| Thống kê | [StatsScreen.tsx](../renderer/src/components/StatsScreen.tsx) |
| Cài đặt | [SettingsScreen.tsx](../renderer/src/components/SettingsScreen.tsx) |

Shared pieces (`Button`, `Modal`, `ConfirmDialog`, `Section`, `Label`…) are in
[ui.tsx](../renderer/src/components/ui.tsx).

The window's minimum is 960×620, and every screen must work there.

## Destructive actions

Deleting always goes through `ConfirmDialog`, which names the thing and what goes with it.

## Element ids

Every interactive element has an `id`, because `scripts/screenshot.ts` drives the window through
them. Rename one and update that script.

| Pattern | Meaning |
|---|---|
| `nav-<view>`, `btn-today` | Sidebar |
| `btn-<verb>-<noun>[-<id>]` | A button, with the row's id when it repeats |
| `input-new-task`, `input-<quadrant>`, `input-step-<id>` | Add a task, a module task, a sub-task |
| `tick-<id>`, `tick-deadline-<id>` | Checkboxes |
| `task-<id>`, `deadline-<id>`, `note-<id>`, `module-<id>` | Rows |
| `day-<date>`, `calendar-<date>` | A day in the week strip, in the month calendar |
| `stats-bar-<key>`, `stats-row-<id>` | A column, a row |
| `column-<todo\|done>`, `quadrant-<name>` | A board column, a group of a module |
| `status-<id>` | The status of a task in a list |
| `modal-<name>` | Dialogs |
