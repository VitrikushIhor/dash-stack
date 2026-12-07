import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LearningTestCatalogPage } from '@/views/learning'
import { LearningTopicCatalogSkeleton } from '@/views/learning/loading'

export const metadata: Metadata = { title: 'Learning tests' }

export default function LearningTestsRoute() {
  return (
    <Suspense fallback={<LearningTopicCatalogSkeleton label='tests' />}>
      <LearningTestCatalogPage />
    </Suspense>
  )
}
