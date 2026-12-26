'use client'

import { useState, type ReactNode } from 'react'

import { useStore } from '@/lib/store'
import { Button } from './ui'

/**
 * The application never downloads or installs on its own, so this strip shows
 * only when there is something to decide. Putting it off lasts for the
 * session; every other state reports itself in Settings.
 */
export function UpdateBanner() {
  const { update, downloadUpdate, installUpdate } = useStore()
  const [dismissed, setDismissed] = useState<string | null>(null)
  if (!update || dismissed === update.availableVersion) return null

  const version = update.availableVersion
  const later = (
    <Button id="btn-dismiss-update" variant="quiet" onClick={() => setDismissed(version)}>
      Để sau
    </Button>
  )

  if (update.status === 'available') {
    return (
      <Strip text={`Đã có bản ${version}. Bạn đang dùng ${update.currentVersion}.`}>
        {later}
        <Button id="btn-download-update" variant="primary" onClick={() => void downloadUpdate()}>
          Tải bản mới
        </Button>
      </Strip>
    )
  }
  if (update.status === 'downloading') {
    return <Strip text={`Đang tải bản ${version}, ${update.percent ?? 0}%`} />
  }
  if (update.status === 'downloaded') {
    return (
      <Strip text={`Đã tải xong bản ${version}.`}>
        {later}
        <Button id="btn-install-update" variant="primary" onClick={() => void installUpdate()}>
          Khởi động lại và cập nhật
        </Button>
      </Strip>
    )
  }
  return null
}

function Strip({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div
      id="banner-update"
      role="status"
      className="flex min-h-12 items-center gap-2 border-b border-line bg-page px-5 py-1.5"
    >
      <span className="flex-1">{text}</span>
      {children}
    </div>
  )
}
