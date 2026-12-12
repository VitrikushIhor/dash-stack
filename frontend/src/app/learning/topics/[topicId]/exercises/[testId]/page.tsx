import type { Metadata } from 'next'
import { LearningPlayer } from '@/views/learning'

export const metadata: Metadata = { title: 'Learning exercise' }

export default async function TopicExercisePage({
  params,
}: {
  params: Promise<{ topicId: string; testId: string }>
}) {
  const { topicId, testId } = await params
  return <LearningPlayer topicId={topicId} testId={testId} />
}
