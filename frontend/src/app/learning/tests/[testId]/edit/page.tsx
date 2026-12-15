import type { Metadata } from 'next'
import { NO_INDEX_ROBOTS } from '@/shared/config'
import { LearningEditor } from '@/views/learning'

export const metadata: Metadata = {
  title: 'Edit Learning test',
  robots: NO_INDEX_ROBOTS,
}

export default async function EditLearningTestPage({
  params,
}: {
  params: Promise<{ testId: string }>
}) {
  const { testId } = await params
  return <LearningEditor testId={testId} />
}
