'use client'

import { Minus, Plus } from 'lucide-react'
import type { ReactNode } from 'react'

import { formatRelativeTime } from '@/lib/days'
import { messageFor } from '@/lib/messages'
import { THEMES, usePrefs } from '@/lib/prefs'
import { useStore } from '@/lib/store'
import { Button, Choice, IconButton, ScreenHeader } from './ui'

export function SettingsScreen() {
  const prefs = usePrefs()
  const { vaultInfo, openVaultFolder, update, checkForUpdate } = useStore()
  const zoom = Math.round(prefs.appZoom * 100)

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Cài đặt" />
      <div className="min-h-0 flex-1 overflow-y-auto bg-page px-5 pb-10">
        <div className="max-w-3xl divide-y divide-line">
          <Row label="Nền">
            <Choice
              idPrefix="theme"
              label="Nền"
              options={THEMES}
              value={prefs.theme}
              onChange={prefs.setTheme}
            />
          </Row>

          <Row label="Cỡ hiển thị" hint="Phím tắt: Ctrl +, Ctrl −, Ctrl 0">
            <IconButton
              id="btn-zoom-out"
              label="Thu nhỏ"
              disabled={!prefs.canZoomOut}
              onClick={() => prefs.stepZoom(-1)}
            >
              <Minus />
            </IconButton>
            <Button id="btn-zoom-reset" variant="quiet" title="Về 100%" onClick={() => prefs.stepZoom(0)}>
              <span className="tabular-nums">{zoom}%</span>
            </Button>
            <IconButton
              id="btn-zoom-in"
              label="Phóng to"
              disabled={!prefs.canZoomIn}
              onClick={() => prefs.stepZoom(1)}
            >
              <Plus />
            </IconButton>
          </Row>

          <Row
            label="Dữ liệu của bạn"
            hint={
              vaultInfo && (
                <>
                  <span id="settings-data-dir" className="select-text break-all">
                    {vaultInfo.dataDir}
                  </span>
                  <br />
                  Chép cả thư mục này là đã sao lưu đủ.
                  {vaultInfo.legacyFileCount > 0 && (
                    <>
                      <br />
                      {vaultInfo.legacyFileCount} tài liệu từ bản cũ vẫn còn nguyên trong thư mục con{' '}
                      <span className="font-medium">assets</span>.
                    </>
                  )}
                </>
              )
            }
          >
            <Button id="btn-open-folder" onClick={() => void openVaultFolder()}>
              Mở thư mục
            </Button>
          </Row>

          {update && (
            <Row
              label={`Phiên bản ${update.currentVersion}`}
              hint={<span id="settings-update-status">{updateStatus(update)}</span>}
            >
              {update.status !== 'unsupported' && (
                <Button
                  id="btn-check-update"
                  disabled={['checking', 'downloading', 'downloaded'].includes(update.status)}
                  onClick={() => void checkForUpdate()}
                >
                  Kiểm tra bản mới
                </Button>
              )}
            </Row>
          )}
        </div>
      </div>
    </div>
  )
}

function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-6 py-4">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{label}</p>
        {hint && <p className="text-ink-2">{hint}</p>}
      </div>
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  )
}

/** Downloading and installing are offered by the banner at the top of the window. */
function updateStatus(update: NonNullable<ReturnType<typeof useStore>['update']>): string {
  switch (update.status) {
    case 'unsupported':
      return 'Bản chạy thẳng từ thư mục này không tự cập nhật.'
    case 'checking':
      return 'Đang kiểm tra…'
    case 'available':
      return `Đã có bản ${update.availableVersion}.`
    case 'downloading':
      return `Đang tải bản ${update.availableVersion}, ${update.percent ?? 0}%.`
    case 'downloaded':
      return `Bản ${update.availableVersion} đã sẵn sàng cài.`
    case 'not-available':
      return `Đang là bản mới nhất${update.checkedAt ? `, kiểm tra ${formatRelativeTime(update.checkedAt)}` : ''}.`
    case 'error':
      return messageFor(update.error ?? '')
    default:
      return 'Ứng dụng tự kiểm tra khi mở và chỉ tải khi bạn đồng ý.'
  }
}
