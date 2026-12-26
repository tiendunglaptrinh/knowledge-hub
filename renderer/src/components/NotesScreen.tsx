'use client'

import { Pin, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import type { Note, NoteKind, UpdateNoteInput } from '@shared/types'
import { formatRelativeTime } from '@/lib/days'
import { NOTE_KIND, NOTE_KINDS } from '@/lib/labels'
import { renderMarkdown } from '@/lib/markdown'
import { useStore } from '@/lib/store'
import { Button, Choice, ConfirmDialog, Empty, IconButton, ScreenHeader, Tabs, inputClass } from './ui'

type Filter = NoteKind | 'all'

export function NotesScreen() {
  const { notes, note, noteKind, noteQuery, filterNotes, searchNotes, openNote, createNote } = useStore()

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader
        title="Notes"
        actions={
          <Button id="btn-add-note" variant="primary" onClick={() => void createNote()}>
            <Plus className="size-4" aria-hidden />
            Ghi chú mới
          </Button>
        }
      >
        <Tabs
          idPrefix="filter-note"
          label="Lọc theo loại"
          options={[
            { value: 'all' as Filter, label: 'Tất cả' },
            ...NOTE_KINDS.map((value) => ({ value: value as Filter, label: NOTE_KIND[value] })),
          ]}
          value={noteKind ?? 'all'}
          onChange={(value) => filterNotes(value === 'all' ? null : value)}
        />
      </ScreenHeader>

      <div className="flex min-h-0 flex-1">
        <div className="flex w-72 shrink-0 flex-col border-r border-line">
          <div className="relative border-b border-line">
            <Search className="pointer-events-none absolute left-4 top-3 size-4 text-ink-3" aria-hidden />
            <input
              id="input-search-notes"
              type="search"
              aria-label="Tìm ghi chú"
              placeholder="Tìm ghi chú"
              className="w-full bg-page py-2.5 pl-10 pr-3 -outline-offset-2 placeholder:text-ink-3"
              value={noteQuery}
              onChange={(event) => searchNotes(event.target.value)}
            />
          </div>
          <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
            {notes.map((item) => (
              <li key={item.id}>
                <button
                  id={`note-${item.id}`}
                  onClick={() => void openNote(item.id)}
                  aria-current={note?.id === item.id ? 'true' : undefined}
                  className={`block w-full px-4 py-2.5 text-left transition
                    ${note?.id === item.id ? 'bg-accent-soft' : 'hover:bg-tint'}`}
                >
                  <span className="flex items-start gap-1.5">
                    <span className="line-clamp-2 min-w-0 flex-1 break-words font-medium">{item.title}</span>
                    {item.pinned && (
                      <Pin className="mt-1 size-3.5 shrink-0 text-accent" fill="currentColor" aria-label="Đã ghim" />
                    )}
                  </span>
                  <span className="line-clamp-1 break-all text-xs text-ink-3">
                    {plainExcerpt(item.excerpt) || NOTE_KIND[item.kind]}
                  </span>
                </button>
              </li>
            ))}
            {notes.length === 0 && (
              <li className="px-3 py-4 text-ink-2">
                {noteQuery.trim() ? 'Không tìm thấy ghi chú nào.' : 'Chưa có ghi chú nào ở mục này.'}
              </li>
            )}
          </ul>
        </div>

        {note ? (
          <NoteEditor key={note.id} note={note} />
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <Empty title="Chọn một ghi chú để đọc">
              Hoặc tạo ghi chú mới cho một trick, một hướng làm bài hay một cách làm việc hiệu quả.
            </Empty>
          </div>
        )}
      </div>
    </div>
  )
}

/** Markdown markers say nothing in a one-line preview. */
function plainExcerpt(excerpt: string): string {
  return excerpt
    .replace(/^\s*(?:#{1,6}|>|[-*+]|\d+\.|```\S*)\s*/gm, '')
    .replace(/[*_`~]{1,3}/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const AUTOSAVE_MS = 600

/**
 * Saves by itself shortly after typing stops, and at once when the note is
 * left. The fields are seeded from `note` only when the editor mounts (it is
 * keyed by id): re-seeding after a save would undo whatever was typed while
 * the save was in flight.
 */
function NoteEditor({ note }: { note: Note }) {
  const { saveNote, deleteNote } = useStore()

  const [title, setTitle] = useState(note.title)
  const [content, setContent] = useState(note.content)
  const [reading, setReading] = useState(note.format === 'markdown' && note.content.trim().length > 0)
  const [saving, setSaving] = useState<'saved' | 'pending' | 'failed'>('saved')
  const [confirming, setConfirming] = useState(false)

  const unsaved = useRef<Omit<UpdateNoteInput, 'id'>>({})
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flush = useRef(async () => {})

  flush.current = async () => {
    if (timer.current) clearTimeout(timer.current)
    const changes = unsaved.current
    if (Object.keys(changes).length === 0) return
    unsaved.current = {}
    const ok = await saveNote({ id: note.id, ...changes })
    // Newer typing wins over the text that failed to save.
    if (!ok) unsaved.current = { ...changes, ...unsaved.current }
    setSaving(ok ? (Object.keys(unsaved.current).length > 0 ? 'pending' : 'saved') : 'failed')
  }

  function change(changes: Omit<UpdateNoteInput, 'id'>) {
    unsaved.current = { ...unsaved.current, ...changes }
    setSaving('pending')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush.current(), AUTOSAVE_MS)
  }

  useEffect(() => {
    const now = () => void flush.current()
    window.addEventListener('blur', now)
    window.addEventListener('beforeunload', now)
    return () => {
      window.removeEventListener('blur', now)
      window.removeEventListener('beforeunload', now)
      now()
    }
  }, [])

  const html = useMemo(() => (reading ? renderMarkdown(content) : ''), [reading, content])
  const titled = title.trim().length > 0

  return (
    <article className="flex min-w-0 flex-1 flex-col bg-page">
      <div className="flex items-start gap-1 pb-1 pl-5 pr-3 pt-3">
        <input
          id="note-title"
          aria-label="Tên ghi chú"
          value={title}
          maxLength={200}
          placeholder="Tên ghi chú"
          autoFocus={note.content.length === 0}
          onFocus={(event) => note.content.length === 0 && event.target.select()}
          onChange={(event) => {
            setTitle(event.target.value)
            // A note must have a name; the old one stands until there is a new one.
            if (event.target.value.trim()) change({ title: event.target.value })
          }}
          className="min-w-0 flex-1 rounded bg-transparent text-base font-semibold leading-7 placeholder:text-ink-3"
        />
        <IconButton
          id="btn-pin-note"
          label={note.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
          pressed={note.pinned}
          onClick={() => void saveNote({ id: note.id, pinned: !note.pinned })}
        >
          <Pin fill={note.pinned ? 'currentColor' : 'none'} />
        </IconButton>
        <IconButton id="btn-delete-note" label="Xoá ghi chú" danger onClick={() => setConfirming(true)}>
          <Trash2 />
        </IconButton>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pb-3 pl-5 pr-4">
        <select
          id="note-kind"
          aria-label="Loại ghi chú"
          value={note.kind}
          onChange={(event) => void saveNote({ id: note.id, kind: event.target.value as NoteKind })}
          className="min-h-8 rounded border border-line bg-page px-2 text-ink-1"
        >
          {NOTE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {NOTE_KIND[kind]}
            </option>
          ))}
        </select>
        <span
          id="note-status"
          role="status"
          className={saving === 'failed' || !titled ? 'font-medium text-alert' : 'text-ink-3'}
        >
          {!titled
            ? 'Hãy đặt tên cho ghi chú'
            : saving === 'failed'
              ? 'Chưa lưu được'
              : saving === 'pending'
                ? 'Đang lưu…'
                : `Đã lưu ${formatRelativeTime(note.updatedAt)}`}
        </span>
        {note.format === 'markdown' && (
          <span className="ml-auto">
            <Choice
              idPrefix="note-mode"
              label="Chế độ xem"
              options={[
                { value: 'read', label: 'Đọc' },
                { value: 'write', label: 'Viết' },
              ]}
              value={reading ? 'read' : 'write'}
              onChange={(mode) => setReading(mode === 'read')}
            />
          </span>
        )}
      </div>

      <div className="border-t border-line min-h-0 flex-1 overflow-y-auto">
        {reading ? (
          content.trim() ? (
            <div
              id="note-reader"
              className="note-prose px-5 py-5"
              // Sanitised in renderMarkdown.
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <Empty title="Ghi chú này còn trống" />
          )
        ) : (
          <textarea
            id="note-content"
            aria-label="Nội dung ghi chú"
            value={content}
            autoFocus={note.content.length > 0}
            spellCheck={false}
            placeholder={'Viết nội dung ở đây. Dùng "# " cho tiêu đề, "- " cho danh sách, **chữ đậm**.'}
            onChange={(event) => {
              setContent(event.target.value)
              change({ content: event.target.value })
            }}
            className="bare-field block h-full w-full resize-none bg-transparent px-5 py-5 text-sm leading-[1.7] placeholder:text-ink-3"
          />
        )}
      </div>

      {confirming && (
        <ConfirmDialog
          id="modal-delete-note"
          title="Xoá ghi chú?"
          body={`“${note.title}” sẽ bị xoá hẳn, cùng bản sao trong thư mục dữ liệu.`}
          confirmLabel="Xoá ghi chú"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            // Nothing left to save: the unmount flush must not write to a note
            // that has just been deleted.
            if (timer.current) clearTimeout(timer.current)
            unsaved.current = {}
            void deleteNote(note.id)
          }}
        />
      )}
    </article>
  )
}
