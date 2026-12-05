import type { Metadata } from 'next'
import { LearningEditor } from '@/views/learning'

export const metadata: Metadata = { title: 'Edit Learning test' }

export default async function EditLearningTestPage({
  params,
}: {
  params: Promise<{ testId: string }>
}) {
  const { testId } = await params
  return <LearningEditor testId={testId} />
}
