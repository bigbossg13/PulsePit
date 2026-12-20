import type { Metadata } from 'next'
import localFont from 'next/font/local'
import './pulse-tokens.css'
import './globals.css'
import Navbar          from '@/components/Navbar'
import SearchProvider  from '@/components/SearchProvider'
import { ThemeProvider } from '@/components/ThemeProvider'

// The suite's type: Space Grotesk for headings, IBM Plex Sans for reading.
// Kept in app/fonts (Latin, from Google Fonts; OFL licences alongside) rather
// than fetched with next/font/google, so builds never depend on Google Fonts.
const display = localFont({
  src: [
    { path: './fonts/SpaceGrotesk-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/SpaceGrotesk-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-display',
  display:  'swap',
})
const body = localFont({
  src: [
    { path: './fonts/IBMPlexSans-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/IBMPlexSans-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/IBMPlexSans-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/IBMPlexSans-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-body',
  display:  'swap',
})

export const metadata: Metadata = {
  title:       'PulsePit — FRC & FTC Resource Hub',
  description: 'The central knowledge base for FIRST Robotics teams. Find guides, code, videos, and docs.',
}

// Runs synchronously before React hydrates — sets `dark` class on <html> to
// prevent a flash of wrong theme. Must be an inline script, not a module.
const themeScript = `
(function() {
  try {
    var t = localStorage.getItem('theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var dark = t === 'dark' || (!t && prefersDark) || (t === 'system' && prefersDark);
    if (dark) document.documentElement.classList.add('dark');
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  } catch(e) {}
})();
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        {/* Blocking theme script — prevents flash of wrong theme */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100">
        <ThemeProvider>
          <Navbar />
          <SearchProvider />
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
