import type { Metadata } from 'next'
import { NO_INDEX_ROBOTS } from '@/shared/config'
import { CreateLearningTopic } from '@/views/learning'

export const metadata: Metadata = {
  title: 'Create a Learning topic',
  robots: NO_INDEX_ROBOTS,
}

export default function CreateLearningTopicRoute() {
  return <CreateLearningTopic />
}
