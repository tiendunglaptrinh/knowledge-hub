'use client'

import { ChecklistScreen } from '@/components/ChecklistScreen'
import { DeadlineScreen } from '@/components/DeadlineScreen'
import { NotesScreen } from '@/components/NotesScreen'
import { SettingsScreen } from '@/components/SettingsScreen'
import { Sidebar } from '@/components/Sidebar'
import { StatsScreen } from '@/components/StatsScreen'
import { UpdateBanner } from '@/components/UpdateBanner'
import { ErrorBanner } from '@/components/ui'
import { PrefsProvider } from '@/lib/prefs'
import { StoreProvider, useStore, type View } from '@/lib/store'

const SCREENS: Record<View, () => React.ReactNode> = {
  deadlines: DeadlineScreen,
  checklists: ChecklistScreen,
  notes: NotesScreen,
  stats: StatsScreen,
  settings: SettingsScreen,
}

export default function Page() {
  return (
    <PrefsProvider>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </PrefsProvider>
  )
}

function Shell() {
  const { status, view, error, dismissError } = useStore()

  if (status === 'no-bridge') return <NoBridgeNotice />
  if (status === 'booting') return null

  const Screen = SCREENS[view]
  return (
    <div className="flex h-screen">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
        <UpdateBanner />
        {error && <ErrorBanner message={error} onDismiss={dismissError} />}
        <div className="min-h-0 flex-1">
          <Screen />
        </div>
      </main>
    </div>
  )
}

/** The renderer is also served on localhost during development. */
function NoBridgeNotice() {
  return (
    <main id="notice-no-bridge" className="mx-auto max-w-md px-6 py-24">
      <h1 className="text-[17px] font-semibold">Hãy mở trong ứng dụng Knowledge Hub</h1>
      <p className="mt-2 text-ink-2">
        Trình duyệt không đọc được dữ liệu trên máy. Chạy <code>npm run dev</code> để mở cửa sổ ứng
        dụng.
      </p>
    </main>
  )
}
