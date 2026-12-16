import { Suspense } from 'react'
import type { Metadata } from 'next'
import { NO_INDEX_ROBOTS } from '@/shared/config'
import { LearningOwnedTestLibraryPage } from '@/views/learning'
import { LearningCatalogPageSkeleton } from '@/views/learning/loading'

export const metadata: Metadata = {
  title: 'My learning tests',
  robots: NO_INDEX_ROBOTS,
}

export default function LearningOwnedTestsRoute() {
  return (
    <Suspense fallback={<LearningCatalogPageSkeleton resource='your tests' />}>
      <LearningOwnedTestLibraryPage />
    </Suspense>
  )
}
