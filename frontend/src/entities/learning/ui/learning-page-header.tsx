import { type ReactNode } from 'react'

export function LearningPageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <header className='flex flex-col gap-4 md:flex-row md:items-end md:justify-between'>
      <div className='space-y-1.5'>
        <p className='text-muted-foreground text-sm font-medium'>{eyebrow}</p>
        <h1 className='text-3xl font-semibold tracking-tight'>{title}</h1>
        {description && (
          <p className='text-muted-foreground max-w-2xl'>{description}</p>
        )}
      </div>
      {actions && <div className='flex flex-wrap gap-2'>{actions}</div>}
    </header>
  )
}
