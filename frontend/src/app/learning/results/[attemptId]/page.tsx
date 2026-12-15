import type { Metadata } from 'next'
import { NO_INDEX_ROBOTS } from '@/shared/config'
import { LearningResultPage } from '@/views/learning'

export const metadata: Metadata = {
  title: 'Learning test result',
  robots: NO_INDEX_ROBOTS,
}

export default async function LearningTestResultRoute({
  params,
  searchParams,
}: {
  params: Promise<{ attemptId: string }>
  searchParams: Promise<{ testId?: string; topicId?: string }>
}) {
  const [{ attemptId }, query] = await Promise.all([params, searchParams])
  return (
    <LearningResultPage
      attemptId={attemptId}
      testId={query.testId}
      topicId={query.topicId}
    />
  )
}
