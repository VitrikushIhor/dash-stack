import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LearningTestCatalogPage } from '@/views/learning'
import { LearningCatalogSkeleton } from '@/views/learning/loading'

export const metadata: Metadata = {
  title: 'Learning tests',
  description: 'Browse public English tests, filter by level and practise.',
}

export default function LearningTestsRoute() {
  return (
    <Suspense fallback={<LearningCatalogSkeleton resource='tests' />}>
      <LearningTestCatalogPage />
    </Suspense>
  )
}
