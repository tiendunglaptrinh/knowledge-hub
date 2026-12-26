# Knowledge Hub

A local-first desktop calendar for study and work: deadlines, daily checklists, notes and the
statistics that show what got done. Everything stays on your own machine, with no server and no
account.

![Today's checklist](shots/01-checklist-day.png)

---

## What it does (v0.3)

| | |
|---|---|
| **Deadline** | Exams, classes, meetings and hand-ins; time, place or link, weekly repeats, a month calendar |
| **Checklist** | One plan per day, with sub-tasks, priorities and carry-over; module plans in an Eisenhower matrix |
| **Notes** | Tricks, methods and ways of working, in Markdown; saved as you type, searchable without diacritics |
| **Thống kê** | Tasks done per day of a month or month of a year, and progress per module |

Not yet: code signing (the installer warns "unknown publisher"), system notifications, undo.

---

## Quick start

Requirements: Node.js 20 or newer, and a desktop session. On WSL that means WSLg, which is
present by default on Windows 11.

```bash
git clone <this repository> knowledge-hub
cd knowledge-hub
npm install                 # also rebuilds better-sqlite3 for Electron's ABI

cp .env.example .env        # optional, but read it — it is where the vault path lives
npm run dev                 # Next dev server + Electron window
```

The first run creates an empty vault and opens on today's checklist.

### Where your files go

In development the vault is `./data` inside the project. An **installed** copy puts it in the
running user's own application-data folder, so each person on a machine gets their own and no
configuration is needed — see [docs/13-distribution.md](docs/13-distribution.md).

**On this development machine, move it to the D: drive** — C: has roughly 15 GB free, D: has
212 GB, and the vault is the only part of this project that grows without bound:

```bash
# .env
KB_DATA_DIR=/mnt/d/KnowledgeHub
```

The application creates the directory on first run. Source code and `node_modules` stay on the
Linux filesystem, which is much faster than a `/mnt/*` mount. Full reasoning in
[docs/adr/0004-vault-location.md](docs/adr/0004-vault-location.md).

The **Cài đặt** screen always shows the resolved path, so the answer to "where are my
files?" is one click away and never a guess.

---

## Commands

```bash
npm run dev          # development: Next dev server on :3100 + Electron
npm start            # run the production renderer from source, no installer
npm run build        # compile main process + static-export the renderer
npm run package      # build an installer into release/  (AppImage/deb, NSIS, dmg)

npm run typecheck    # both TypeScript projects
npm run smoke        # 109 end-to-end checks against a real database and real files
npm run shots        # drive the real window, check it, write screenshots to shots/
```

`npm run smoke` is the one to run before trusting a change. It exercises the real SQLite
schema and the real filesystem vault, with no mocks, and takes a few seconds. See [docs/12-testing.md](docs/12-testing.md).

---

## Screens

| | |
|---|---|
| ![Deadlines](shots/05-deadlines.png) | ![Module checklist](shots/04-module-groups.png) |
| ![Notes](shots/07-notes-read.png) | ![Statistics](shots/08-stats-month.png) |

---

## Architecture in one paragraph

Electron with two processes. The **main process** owns everything real: SQLite, the filesystem
vault. The **renderer** is a statically exported Next.js application with
no Node access at all — it talks to the main process over a typed IPC contract that plays the
role a REST API would play in a web app. Between them sits a preload bridge exposing a fixed
list of twenty-seven IPC operations, plus two `webFrame` calls for window zoom that never reach the
main process at all, and nothing else. Inside the main process the layering is
conventional: IPC handlers are thin, services own the rules, repositories own the SQL, and
`src/core` defines the interfaces that keep those apart.

Read [docs/03-architecture.md](docs/03-architecture.md) for the real version.

---

## Documentation

Technical documentation is in English, matching the code identifiers. The end-user guide is in
Vietnamese. Start at [docs/README.md](docs/README.md).

| | |
|---|---|
| [01 Overview](docs/01-overview.md) | Problem, goals, non-goals, glossary |
| [02 Requirements](docs/02-requirements.md) | Functional and non-functional requirements |
| [03 Architecture](docs/03-architecture.md) | Processes, layers, and the rules between them |
| [04 Data model](docs/04-data-model.md) | Schema, invariants, migration policy |
| [05 IPC contract](docs/05-ipc-contract.md) | Every channel, payload and error code |
| [06 Storage layout](docs/06-storage-layout.md) | The vault on disk, backup, recovery |
| [07 Security](docs/07-security.md) | Threat model and Electron hardening |
| [08 UI guide](docs/08-ui-guide.md) | Screens, design tokens, element ids |
| [09 Development](docs/09-development.md) | Setup, scripts, build pipeline, debugging |
| [10 User guide](docs/10-user-guide.md) | Hướng dẫn sử dụng (tiếng Việt) |
| [11 Roadmap](docs/11-roadmap.md) | What comes next and what it would touch |
| [12 Testing](docs/12-testing.md) | Strategy and what the smoke test covers |
| [13 Distribution](docs/13-distribution.md) | Packaging, signing, updates, first-run for other people |
| [ADRs](docs/adr/README.md) | Why the significant decisions went the way they did |

---

## Licence

MIT. See [LICENSE](LICENSE).
