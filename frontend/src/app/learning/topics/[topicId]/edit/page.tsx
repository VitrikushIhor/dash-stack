import type { Metadata } from 'next'
import { LearningTopicEditor } from '@/views/learning'

export const metadata: Metadata = { title: 'Edit Learning topic' }

export default async function LearningTopicEditorRoute({
  params,
}: {
  params: Promise<{ topicId: string }>
}) {
  const { topicId } = await params
  return <LearningTopicEditor topicId={topicId} />
}
