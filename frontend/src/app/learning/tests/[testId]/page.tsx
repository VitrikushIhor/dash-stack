import type { Metadata } from 'next'
import { LearningPlayer } from '@/views/learning'

export const metadata: Metadata = { title: 'Learning test' }

export default async function LearningTestPage({
  params,
}: {
  params: Promise<{ testId: string }>
}) {
  const { testId } = await params
  return <LearningPlayer testId={testId} />
}
