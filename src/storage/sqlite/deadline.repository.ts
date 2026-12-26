import type { Deadline } from '../../shared/types'
import type { DeadlineRepository } from '../../core/ports/repositories'
import type { Db } from '../database'
import { toDeadline, type DeadlineRow } from './rows'

/** Bind object for UPDATE — `createdAt` and `seriesId` are immutable. */
type DeadlineUpdateParams = Omit<Deadline, 'createdAt' | 'seriesId'>

export class SqliteDeadlineRepository implements DeadlineRepository {
  private readonly stmt

  constructor(db: Db) {
    this.stmt = {
      // NULLs sort first in SQLite, which puts an all-day entry at the top of
      // its day — where a wall calendar would print it.
      list: db.prepare<[], DeadlineRow>(
        `SELECT * FROM deadlines ORDER BY day ASC, time ASC, created_at ASC`,
      ),
      findById: db.prepare<[string], DeadlineRow>(`SELECT * FROM deadlines WHERE id = ?`),
      insert: db.prepare<Deadline>(`
        INSERT INTO deadlines
          (id, title, kind, day, time, end_time, place, note, series_id, done_at,
           created_at, updated_at)
        VALUES
          (@id, @title, @kind, @day, @time, @endTime, @place, @note, @seriesId, @doneAt,
           @createdAt, @updatedAt)
      `),
      update: db.prepare<DeadlineUpdateParams>(`
        UPDATE deadlines
           SET title = @title, kind = @kind, day = @day, time = @time, end_time = @endTime,
               place = @place, note = @note, done_at = @doneAt, updated_at = @updatedAt
         WHERE id = @id
      `),
      delete: db.prepare<[string]>(`DELETE FROM deadlines WHERE id = ?`),
      deleteSeriesFrom: db.prepare<[string, string]>(
        `DELETE FROM deadlines WHERE series_id = ? AND day >= ?`,
      ),
    }
  }

  list(): Deadline[] {
    return this.stmt.list.all().map(toDeadline)
  }

  findById(id: string): Deadline | null {
    const row = this.stmt.findById.get(id)
    return row ? toDeadline(row) : null
  }

  insert(deadline: Deadline): void {
    this.stmt.insert.run(deadline)
  }

  update(deadline: Deadline): void {
    const { createdAt: _createdAt, seriesId: _seriesId, ...params } = deadline
    this.stmt.update.run(params)
  }

  delete(id: string): void {
    this.stmt.delete.run(id)
  }

  deleteSeriesFrom(seriesId: string, day: string): number {
    return this.stmt.deleteSeriesFrom.run(seriesId, day).changes
  }
}
