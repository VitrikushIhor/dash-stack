import type { Metadata } from 'next'
import { LearningTopicPage } from '@/views/learning'

export const metadata: Metadata = { title: 'Learning topic' }

export default async function TopicPage({
  params,
}: {
  params: Promise<{ topicId: string }>
}) {
  const { topicId } = await params
  return <LearningTopicPage key={topicId} topicId={topicId} />
}
