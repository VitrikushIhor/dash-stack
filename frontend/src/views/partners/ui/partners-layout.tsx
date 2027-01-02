import { type ReactNode } from 'react'
import { cn } from '@/shared/lib'

type PartnersLayoutProps = {
  title?: string
  description?: string
  actions?: ReactNode
  children?: ReactNode
  className?: string
}

export function PartnersLayout({
  title = 'Find a partner',
  description = 'Send a short request. The chat opens when the other person accepts.',
  actions,
  children,
  className,
}: PartnersLayoutProps) {
  return (
    <main
      className={cn('mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8', className)}
    >
      <header className='flex flex-col gap-4 md:flex-row md:items-end md:justify-between'>
        <div className='space-y-1.5'>
          <p className='text-muted-foreground text-sm font-semibold'>
            Partners
          </p>
          <h1 className='text-3xl font-bold tracking-tight'>{title}</h1>
          <p className='text-muted-foreground'>{description}</p>
        </div>
        {actions && <div className='flex flex-wrap gap-4'>{actions}</div>}
      </header>
      {children}
    </main>
  )
}
