import { type ReactNode } from 'react'

export function PartnersLayout({ children }: { children?: ReactNode }) {
  return (
    <main className='mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8'>
      <h1 className='text-3xl font-bold tracking-tight'>Find a partner</h1>
      {children}
    </main>
  )
}
