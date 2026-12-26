/**
 * Composition root.
 *
 * Every `new` in the application happens here. Services receive their
 * collaborators as constructor arguments and never construct or import a
 * concrete repository, which is what keeps `src/modules` testable with a fake
 * store and no Electron in sight.
 *
 * Startup order matters and is enforced by the code below:
 *   1. resolve configuration (where is the vault?)
 *   2. create and probe the vault directory — fail loudly if unwritable
 *   3. open SQLite and run migrations
 *   4. wire services
 *
 * See docs/03-architecture.md#composition-root.
 */

import type { AppConfig } from './config'
import { openDatabase, type Db } from '../storage/database'
import { FsNoteStore } from '../storage/fs/note-store'
import { probeVault } from '../storage/fs/vault-path'
import { SqliteChecklistRepository } from '../storage/sqlite/checklist.repository'
import { SqliteDeadlineRepository } from '../storage/sqlite/deadline.repository'
import { SqliteNoteRepository } from '../storage/sqlite/note.repository'
import type { UnitOfWork } from '../core/ports/repositories'
import { ChecklistService } from '../modules/checklist/checklist.service'
import { DeadlineService } from '../modules/deadline/deadline.service'
import { NoteService } from '../modules/note/note.service'
import { VaultService } from '../modules/vault/vault.service'
import { UpdateService } from './updater'
import { logger } from './logger'

export interface Container {
  config: AppConfig
  db: Db
  deadlines: DeadlineService
  notes: NoteService
  checklists: ChecklistService
  vault: VaultService
  updates: UpdateService
  dispose(): void
}

export async function createContainer(config: AppConfig): Promise<Container> {
  await probeVault(config.dataDir)

  const noteStore = new FsNoteStore(config.dataDir)
  await noteStore.init()

  const { db, fromVersion, toVersion } = openDatabase(config.databasePath)
  if (fromVersion !== toVersion) {
    logger.info(`database migrated from schema v${fromVersion} to v${toVersion}`)
  }

  const deadlineRepo = new SqliteDeadlineRepository(db)
  const noteRepo = new SqliteNoteRepository(db)
  const checklistRepo = new SqliteChecklistRepository(db)

  // better-sqlite3 returns a callable wrapper from `db.transaction`; calling
  // one inside another nests via SAVEPOINT, which is why services may compose
  // freely without tracking depth themselves.
  const uow: UnitOfWork = { run: (work) => db.transaction(work)() }

  const deadlines = new DeadlineService(deadlineRepo, uow)
  const notes = new NoteService(noteRepo, noteStore, uow)
  const checklists = new ChecklistService(checklistRepo, uow)
  const vault = new VaultService(db, noteStore.rootDir)

  // Not given the database or the vault: an update concerns the application
  // binary, and nothing it does touches the user's data.
  const updates = new UpdateService(UpdateService.isSupported())

  logger.info(`vault ready at ${noteStore.rootDir}`)

  return {
    config,
    db,
    deadlines,
    notes,
    checklists,
    vault,
    updates,
    dispose() {
      updates.dispose()
      // Checkpoints the WAL and releases the file lock. Without this a
      // -wal file can survive a hard quit and confuse a later backup.
      try {
        db.pragma('wal_checkpoint(TRUNCATE)')
        db.close()
      } catch (error) {
        logger.warn(`failed to close the database cleanly: ${String(error)}`)
      }
    },
  }
}
