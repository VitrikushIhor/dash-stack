import type { Metadata } from 'next'
import { LearningOwnedTopicLibraryPage } from '@/views/learning'

export const metadata: Metadata = { title: 'My learning topics' }

export default function LearningOwnedTopicsRoute() {
  return <LearningOwnedTopicLibraryPage />
}
