import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LearningTopicCatalogPage } from '@/views/learning'
import { LearningCatalogPageSkeleton } from '@/views/learning/loading'

export const metadata: Metadata = {
  title: 'Learning topics',
  description: 'Browse public learning topics and exercises.',
}

export default function LearningTopicsRoute() {
  return (
    <Suspense fallback={<LearningCatalogPageSkeleton resource='topics' />}>
      <LearningTopicCatalogPage />
    </Suspense>
  )
}
