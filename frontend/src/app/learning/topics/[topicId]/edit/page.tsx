import type { Metadata } from 'next'
import { NO_INDEX_ROBOTS } from '@/shared/config'
import { LearningTopicEditor } from '@/views/learning'

export const metadata: Metadata = {
  title: 'Edit Learning topic',
  robots: NO_INDEX_ROBOTS,
}

export default async function LearningTopicEditorRoute({
  params,
}: {
  params: Promise<{ topicId: string }>
}) {
  const { topicId } = await params
  return <LearningTopicEditor topicId={topicId} />
}
