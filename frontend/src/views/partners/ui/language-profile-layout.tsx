import { type ReactNode } from 'react'

export function LanguageProfileLayout({ children }: { children: ReactNode }) {
  return (
    <main className='mx-auto max-w-200 space-y-6 px-4 py-8 sm:px-8'>
      <header className='space-y-1.5'>
        <p className='text-muted-foreground text-sm font-semibold'>Partners</p>
        <h1 className='text-3xl font-bold tracking-tight'>
          Your language profile
        </h1>
        <p className='text-muted-foreground'>
          People see this when they look for a partner. Your email and date of
          birth stay private.
        </p>
      </header>
      {children}
    </main>
  )
}
