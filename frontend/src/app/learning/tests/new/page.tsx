import type { Metadata } from 'next'
import { NO_INDEX_ROBOTS } from '@/shared/config'
import { CreateLearningTest } from '@/views/learning'

export const metadata: Metadata = {
  title: 'Create a Learning test',
  robots: NO_INDEX_ROBOTS,
}

export default function NewLearningTestPage() {
  return <CreateLearningTest />
}
