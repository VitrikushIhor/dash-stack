import type { Metadata } from 'next'
import { CreateLearningTopic } from '@/views/learning'

export const metadata: Metadata = { title: 'Create a Learning topic' }

export default function CreateLearningTopicRoute() {
  return <CreateLearningTopic />
}
