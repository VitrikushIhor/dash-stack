import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LearningTestCopySourcePickerPage } from '@/views/learning'
import { LearningTopicCatalogSkeleton } from '@/views/learning/loading'

export const metadata: Metadata = { title: 'Add topic exercises' }

export default function LearningTopicExerciseSourcesRoute() {
  return (
    <Suspense fallback={<LearningTopicCatalogSkeleton label='tests to add' />}>
      <LearningTestCopySourcePickerPage />
    </Suspense>
  )
}
