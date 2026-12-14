import type { ReactNode } from 'react'

export function LearningListPage({
  title,
  description,
  actions,
  children,
}: {
  title: string
  description: string
  actions: ReactNode
  children: ReactNode
}) {
  return (
    <main className='mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-6'>
      <header className='space-y-2'>
        <p className='text-muted-foreground text-sm'>Learning</p>
        <h1 className='text-3xl font-semibold'>{title}</h1>
        <p className='text-muted-foreground max-w-2xl'>{description}</p>
        <div className='flex flex-wrap gap-2 pt-2'>{actions}</div>
      </header>
      {children}
    </main>
  )
}
