import { Suspense } from 'react'
import type { Metadata } from 'next'
import { NO_INDEX_ROBOTS } from '@/shared/config'
import { LearningOwnedTopicLibraryPage } from '@/views/learning'
import { LearningCatalogSkeleton } from '@/views/learning/loading'

export const metadata: Metadata = {
  title: 'My learning topics',
  robots: NO_INDEX_ROBOTS,
}

export default function LearningOwnedTopicsRoute() {
  return (
    <Suspense fallback={<LearningCatalogSkeleton resource='your topics' />}>
      <LearningOwnedTopicLibraryPage />
    </Suspense>
  )
}
