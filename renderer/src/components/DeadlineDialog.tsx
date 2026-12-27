'use client'

import { useState } from 'react'

import type { Deadline, DeadlineKind } from '@shared/types'
import { formatDay } from '@/lib/days'
import { DEADLINE_KIND, DEADLINE_KINDS } from '@/lib/labels'
import { useStore } from '@/lib/store'
import { Button, Choice, ConfirmDialog, Field, Modal, inputClass } from './ui'

/** One form for adding and editing. */
export function DeadlineDialog({
  deadline,
  defaults,
  onClose,
}: {
  /** Null when adding. */
  deadline: Deadline | null
  defaults: { day: string; kind: DeadlineKind }
  onClose: () => void
}) {
  const { createDeadline, updateDeadline, deleteDeadline, error } = useStore()

  const [title, setTitle] = useState(deadline?.title ?? '')
  const [kind, setKind] = useState(deadline?.kind ?? defaults.kind)
  const [day, setDay] = useState(deadline?.day ?? defaults.day)
  const [time, setTime] = useState(deadline?.time ?? '')
  const [endTime, setEndTime] = useState(deadline?.endTime ?? '')
  const [place, setPlace] = useState(deadline?.place ?? '')
  const [note, setNote] = useState(deadline?.note ?? '')
  const [repeatUntil, setRepeatUntil] = useState('')
  /** Set by the first attempt to save; until then nothing is called wrong. */
  const [tried, setTried] = useState(false)
  const [failed, setFailed] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const findProblem = () =>
    title.trim().length === 0
      ? 'Hãy nhập tên deadline.'
      : day.length === 0
        ? 'Hãy chọn ngày.'
        : endTime && !time
          ? 'Hãy nhập giờ bắt đầu, hoặc bỏ giờ kết thúc.'
          : endTime && endTime <= time
            ? 'Giờ kết thúc phải sau giờ bắt đầu.'
            : repeatUntil && repeatUntil < day
              ? 'Ngày kết thúc lặp phải sau ngày bắt đầu.'
              : null

  async function submit() {
    setTried(true)
    if (findProblem()) return

    const fields = {
      title,
      kind,
      day,
      time: time || null,
      endTime: endTime || null,
      place: place || null,
      note: note || null,
    }
    const ok = deadline
      ? await updateDeadline({ id: deadline.id, ...fields })
      : await createDeadline({ ...fields, repeatUntil: repeatUntil || null })
    if (ok) onClose()
    else setFailed(true)
  }

  if (deleting && deadline) {
    const remove = async (following: boolean) => {
      if (await deleteDeadline(deadline.id, following)) onClose()
      else setDeleting(false)
    }
    return (
      <ConfirmDialog
        id="modal-delete-deadline"
        title="Xoá deadline?"
        body={
          deadline.seriesId
            ? `“${deadline.title}” lặp lại hằng tuần. Bạn muốn xoá riêng ngày ${formatDay(deadline.day)}, hay cả các tuần sau đó?`
            : `“${deadline.title}” ngày ${formatDay(deadline.day)} sẽ bị xoá hẳn.`
        }
        confirmLabel={deadline.seriesId ? 'Xoá cả các tuần sau' : 'Xoá deadline'}
        extra={
          deadline.seriesId ? (
            <Button id="btn-delete-one" variant="danger" onClick={() => void remove(false)}>
              Chỉ xoá ngày {formatDay(deadline.day)}
            </Button>
          ) : undefined
        }
        onConfirm={() => void remove(deadline.seriesId !== null)}
        onCancel={() => setDeleting(false)}
      />
    )
  }

  // The banner is behind the dialog, so a refused save is repeated here.
  const message = (tried ? findProblem() : null) ?? (failed ? error : null)

  return (
    <Modal
      id="modal-deadline"
      title={deadline ? 'Sửa deadline' : 'Thêm deadline'}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          {deadline && (
            <Button
              id="btn-delete-deadline"
              variant="danger"
              className="mr-auto"
              onClick={() => setDeleting(true)}
            >
              Xoá
            </Button>
          )}
          <Button id="btn-cancel-deadline" onClick={onClose}>
            Huỷ
          </Button>
          <Button id="btn-save-deadline" variant="primary" type="submit">
            {deadline ? 'Lưu thay đổi' : 'Thêm deadline'}
          </Button>
        </>
      }
    >
      <Field id="deadline-title" label="Tên">
        <input
          id="deadline-title"
          className={inputClass}
          value={title}
          autoFocus
          maxLength={200}
          placeholder="Tên deadline"
          onChange={(event) => setTitle(event.target.value)}
        />
      </Field>

      <Choice
        idPrefix="deadline-kind"
        label="Loại deadline"
        options={DEADLINE_KINDS.map((value) => ({ value, label: DEADLINE_KIND[value] }))}
        value={kind}
        onChange={setKind}
      />

      <div className="flex gap-3">
        <Field id="deadline-day" label="Ngày">
          <input
            id="deadline-day"
            type="date"
            className={inputClass}
            value={day}
            onChange={(event) => setDay(event.target.value)}
          />
        </Field>
        <Field id="deadline-time" label={kind === 'submit' || kind === 'other' ? 'Trước giờ' : 'Bắt đầu'}>
          <input
            id="deadline-time"
            type="time"
            className={inputClass}
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </Field>
        {(kind === 'exam' || kind === 'class' || kind === 'meeting' || endTime) && (
          <Field id="deadline-end" label="Kết thúc">
            <input
              id="deadline-end"
              type="time"
              className={inputClass}
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
            />
          </Field>
        )}
      </div>

      {!deadline && (
        <Field id="deadline-repeat" label="Lặp hằng tuần đến hết ngày" optional>
          <input
            id="deadline-repeat"
            type="date"
            className={inputClass}
            value={repeatUntil}
            min={day}
            onChange={(event) => setRepeatUntil(event.target.value)}
          />
        </Field>
      )}

      <Field id="deadline-place" label="Phòng hoặc link" optional>
        <input
          id="deadline-place"
          placeholder="Phòng, địa chỉ hoặc link họp"
          className={inputClass}
          value={place}
          maxLength={300}
          onChange={(event) => setPlace(event.target.value)}
        />
      </Field>

      <Field id="deadline-note" label="Ghi thêm" optional>
        <textarea
          id="deadline-note"
          placeholder="Những điều cần nhớ"
          className={`${inputClass} min-h-20 resize-y`}
          value={note}
          maxLength={2000}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>

      {message && (
        <p role="alert" className="font-medium text-alert">
          {message}
        </p>
      )}
    </Modal>
  )
}
