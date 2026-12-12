import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LearningOwnedTestLibraryPage } from '@/views/learning'
import { LearningCatalogSkeleton } from '@/views/learning/loading'

export const metadata: Metadata = { title: 'My learning tests' }

export default function LearningOwnedTestsRoute() {
  return (
    <Suspense fallback={<LearningCatalogSkeleton resource='your tests' />}>
      <LearningOwnedTestLibraryPage />
    </Suspense>
  )
}
