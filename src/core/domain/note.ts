/**
 * Pure note rules: the closed sets, and how a note becomes a file.
 *
 * No storage, no Electron — the same constraint as the rest of `src/core`.
 * The Vietnamese labels for these kinds live in the renderer, because they are
 * display text and this layer has no language.
 */

import type { Note, NoteFormat, NoteKind } from '../../shared/types'
import { extensionForFormat } from '../../shared/text-format'

/** Mirrors the `CHECK` constraint in migration 5; kept in step by hand. */
export const NOTE_KINDS: readonly NoteKind[] = ['trick', 'method', 'workflow', 'other']

export const NOTE_FORMATS: readonly NoteFormat[] = ['markdown', 'text']

/** The kind assigned when the caller does not choose one. */
export const DEFAULT_NOTE_KIND: NoteKind = 'other'
export const DEFAULT_NOTE_FORMAT: NoteFormat = 'markdown'

export function isNoteKind(value: unknown): value is NoteKind {
  return typeof value === 'string' && (NOTE_KINDS as readonly string[]).includes(value)
}

export function isNoteFormat(value: unknown): value is NoteFormat {
  return value === 'markdown' || value === 'text'
}

export function noteExtension(format: NoteFormat): string {
  return extensionForFormat(format)
}

/** `Ôn tập Spring Security` -> `Ôn tập Spring Security.md`. */
export function noteFilename(note: Pick<Note, 'title' | 'format'>): string {
  return `${note.title}.${noteExtension(note.format)}`
}

/**
 * The note as it is written to disk: YAML front matter, then the body.
 *
 * Front matter rather than a JSON sidecar because a note is *already* a text
 * file — a second file beside it to say what it is would be worse than the
 * convention every Markdown tool already understands. A `.txt` note carries
 * the same header: it costs four lines and keeps one recovery format instead
 * of two.
 *
 * Values use YAML's single-quoted style, where the only escape is a doubled
 * `''`. That is enough here because every field is either an ISO timestamp, a
 * value from a closed set, or a title that has already had its whitespace
 * collapsed to single spaces — so none of them can contain a line break.
 */
export function toNoteFile(note: Note): string {
  const front = [
    '---',
    `id: ${quote(note.id)}`,
    `title: ${quote(note.title)}`,
    `kind: ${quote(note.kind)}`,
    `format: ${quote(note.format)}`,
    `pinned: ${note.pinned}`,
    `createdAt: ${quote(note.createdAt)}`,
    `updatedAt: ${quote(note.updatedAt)}`,
    '---',
    '',
  ].join('\n')

  return `${front}${note.content}\n`
}

function quote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}
