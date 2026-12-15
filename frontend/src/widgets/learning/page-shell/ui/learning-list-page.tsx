import type { ReactNode } from 'react'
import { LearningPageHeader } from '@/entities/learning'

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
    <main className='mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8'>
      <LearningPageHeader
        eyebrow='Learning'
        title={title}
        description={description}
        actions={actions}
      />
      {children}
    </main>
  )
}
