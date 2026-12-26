import type { Metadata, Viewport } from 'next'
// Bundled, because the CSP allows no remote origin and Windows does not
// ship it. The package includes the Vietnamese subset.
import '@fontsource-variable/inter'
import './globals.css'

export const metadata: Metadata = {
  title: 'Knowledge Hub',
  description: 'Deadline, checklist và ghi chú — lưu hoàn toàn trên máy của bạn.',
}

export const viewport: Viewport = {
  themeColor: '#1f1f21',
}

/**
 * Content Security Policy for the renderer.
 *
 * `script-src` must include `'unsafe-inline'`. A statically exported Next app
 * bootstraps through inline `<script>` tags, and the two ways to allow those
 * — a per-request nonce or a build-time hash list — both need a server we do
 * not have. Without it the page loads and never hydrates.
 *
 * That is an honest weakening, so it is worth being precise about what the
 * policy still buys. Every script in this window comes from the local bundle;
 * there is no remote content, no user-supplied HTML that reaches the DOM
 * unsanitised (see lib/markdown.ts), and no network origin to exfiltrate to. The
 * policy still blocks remote script hosts, `<object>`/`<embed>`, form
 * submission and base-tag hijacking.
 *
 * The real isolation boundary is not this header — it is `contextIsolation`,
 * `sandbox`, `nodeIntegration: false` and the fixed method list in the preload
 * bridge. See docs/07-security.md.
 *
 * `'unsafe-eval'` is development-only: the Next dev server needs it for hot
 * reload. `NODE_ENV` is substituted at build time, so the packaged policy does
 * not contain it.
 */
const CSP = [
  "default-src 'self' app:",
  process.env.NODE_ENV === 'production'
    ? "script-src 'self' app: 'unsafe-inline'"
    : "script-src 'self' app: 'unsafe-inline' 'unsafe-eval'",
  // Next injects a style element at runtime; Tailwind output is a static file.
  "style-src 'self' app: 'unsafe-inline'",
  "img-src 'self' app: data: blob:",
  "font-src 'self' app: data:",
  "frame-src 'none'",
  process.env.NODE_ENV === 'production'
    ? "connect-src 'self' app:"
    : "connect-src 'self' app: ws://localhost:3100 http://localhost:3100",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/**
 * Applies the saved theme and zoom before the first paint, so the light theme
 * does not flash dark on every launch. React cannot do it: reading storage
 * during the first render would disagree with the prerendered HTML.
 *
 * The key and the rules must stay in step with lib/prefs.tsx.
 */
const PREPAINT = `
try {
  var p = JSON.parse(localStorage.getItem('kb.prefs.v3') || '{}');
  var light = p.theme === 'light' ||
    (p.theme === 'system' && !matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  if (typeof p.appZoom === 'number' && p.appZoom > 0 && window.knowledgeHub)
    window.knowledgeHub.view.setZoomFactor(p.appZoom);
} catch (e) {}
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" data-theme="dark" suppressHydrationWarning>
      <head>
        <meta httpEquiv="Content-Security-Policy" content={CSP} />
        {/* Inline on purpose: an external file would be fetched after paint,
            which is the flash this exists to prevent. Allowed by the
            `'unsafe-inline'` in `script-src` that the static export needs
            anyway — see the note on CSP above. */}
        <script dangerouslySetInnerHTML={{ __html: PREPAINT }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
