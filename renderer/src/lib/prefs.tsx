'use client'

/**
 * Appearance: theme and window zoom.
 *
 * Kept in `localStorage`, not in the vault: it describes this machine's copy
 * of the application, not the user's data.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { getBridge } from './bridge'

export type ThemeName = 'light' | 'dark' | 'system'

export const THEMES: readonly { value: ThemeName; label: string }[] = [
  { value: 'dark', label: 'Tối' },
  { value: 'light', label: 'Sáng' },
  { value: 'system', label: 'Theo máy' },
]

export type ChecklistLayout = 'board' | 'list'

interface Prefs {
  checklistLayout: ChecklistLayout
  theme: ThemeName
  /** Electron zoom factor for the whole window. */
  appZoom: number
}

const DEFAULTS: Prefs = { theme: 'dark', appZoom: 1, checklistLayout: 'board' }
const ZOOM_STEPS = [0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.5, 1.75, 2]

/**
 * `v3` because the older key holds themes and fonts that no longer exist.
 * Read by the pre-paint script in layout.tsx too.
 */
const PREFS_KEY = 'kb.prefs.v3'

function nearestStep(value: number): number {
  return ZOOM_STEPS.reduce((best, step) =>
    Math.abs(step - value) < Math.abs(best - value) ? step : best,
  )
}

function parsePrefs(raw: string | null): Prefs {
  try {
    const value = JSON.parse(raw ?? '{}') as Partial<Record<keyof Prefs, unknown>>
    return {
      theme: THEMES.find((t) => t.value === value.theme)?.value ?? DEFAULTS.theme,
      appZoom: typeof value.appZoom === 'number' ? nearestStep(value.appZoom) : DEFAULTS.appZoom,
      checklistLayout: value.checklistLayout === 'list' ? 'list' : DEFAULTS.checklistLayout,
    }
  } catch {
    return DEFAULTS
  }
}

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)')

function apply(prefs: Prefs): void {
  const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && systemDark().matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  getBridge()?.view.setZoomFactor(prefs.appZoom)
}

export interface PrefsStore extends Prefs {
  setTheme(theme: ThemeName): void
  setChecklistLayout(layout: ChecklistLayout): void
  /** `+1` / `−1` along the zoom steps; `0` resets. */
  stepZoom(delta: number): void
  canZoomIn: boolean
  canZoomOut: boolean
}

const PrefsContext = createContext<PrefsStore | null>(null)

export function PrefsProvider({ children }: { children: ReactNode }) {
  // Starts at the defaults and is corrected on mount, so the first render
  // agrees with the prerendered HTML.
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS)

  useEffect(() => {
    const stored = parsePrefs(window.localStorage.getItem(PREFS_KEY))
    setPrefs(stored)
    apply(stored)
  }, [])

  useEffect(() => {
    if (prefs.theme !== 'system') return
    const media = systemDark()
    const onChange = () => apply(prefs)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [prefs])

  const commit = useCallback((next: Prefs) => {
    setPrefs(next)
    apply(next)
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(next))
  }, [])

  const store = useMemo<PrefsStore>(() => {
    const index = ZOOM_STEPS.indexOf(nearestStep(prefs.appZoom))
    return {
      ...prefs,
      setTheme: (theme) => commit({ ...prefs, theme }),
      setChecklistLayout: (checklistLayout) => commit({ ...prefs, checklistLayout }),
      stepZoom: (delta) =>
        commit({
          ...prefs,
          appZoom: delta === 0 ? DEFAULTS.appZoom : (ZOOM_STEPS[index + delta] ?? prefs.appZoom),
        }),
      canZoomIn: index < ZOOM_STEPS.length - 1,
      canZoomOut: index > 0,
    }
  }, [prefs, commit])

  // Ctrl/Cmd with +, − and 0. `event.code` as well as `event.key`: the plus key
  // reports as `=` unshifted, and differently again on other layouts.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return
      const plus = ['Equal', 'NumpadAdd'].includes(event.code) || event.key === '+'
      const minus = ['Minus', 'NumpadSubtract'].includes(event.code) || event.key === '-'
      const zero = ['Digit0', 'Numpad0'].includes(event.code)
      if (!plus && !minus && !zero) return
      event.preventDefault()
      store.stepZoom(zero ? 0 : plus ? 1 : -1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [store])

  return <PrefsContext.Provider value={store}>{children}</PrefsContext.Provider>
}

export function usePrefs(): PrefsStore {
  const store = useContext(PrefsContext)
  if (!store) throw new Error('usePrefs must be used inside <PrefsProvider>')
  return store
}
