import React, { type ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'

interface StudyEmptyStateProps {
  title?: string
  description?: string
  actions?: ReactNode
}

export function StudyEmptyState({
  title = 'No Cards Available',
  description = 'There are no cards available for this study session.',
  actions,
}: StudyEmptyStateProps) {
  return (
    <div className='flex min-h-150 w-full items-center justify-center p-4'>
      <div className='bg-card border-border flex max-w-md flex-col items-center rounded-xl border p-8 text-center shadow-sm'>
        <AlertCircle className='text-muted-foreground mb-4 h-12 w-12' />
        <h3 className='mb-2 text-xl font-bold'>{title}</h3>
        <p className='text-muted-foreground'>{description}</p>
        {actions && (
          <div className='mt-6 flex flex-wrap justify-center gap-2'>
            {actions}
          </div>
        )}
      </div>
    </div>
  )
}
