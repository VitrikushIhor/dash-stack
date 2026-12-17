import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import {
  DirectionProvider,
  DirectionScript,
  PaletteProvider,
  PaletteScript,
  QueryProvider,
  ThemeProvider,
} from '@/shared/lib/providers'
import '@/shared/styles/index.css'
import { Toaster } from '@/shared/ui/core/sonner'
import { AuthSessionSync } from '@/features/auth'

const inter = Inter({ subsets: ['latin', 'latin-ext'] })

export const metadata: Metadata = {
  title: 'DashStack',
  description: 'Modern dashboard application',
  icons: { icon: '/images/favicon.png' },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang='en' suppressHydrationWarning>
      <body className={inter.className}>
        <DirectionScript />
        <PaletteScript />
        <QueryProvider>
          <NuqsAdapter>
            <ThemeProvider>
              <PaletteProvider>
                <DirectionProvider>
                  <AuthSessionSync>{children}</AuthSessionSync>
                  <Toaster duration={5000} />
                </DirectionProvider>
              </PaletteProvider>
            </ThemeProvider>
          </NuqsAdapter>
        </QueryProvider>
      </body>
    </html>
  )
}
