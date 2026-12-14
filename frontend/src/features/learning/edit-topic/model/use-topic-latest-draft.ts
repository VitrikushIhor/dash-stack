'use client'

import { useCallback, useState } from 'react'
import { LearningApiError } from '@/entities/learning'
import type { TopicDraftView } from './learning-topic-editor-operations'

// A missing draft is an error when the caller expects one (access recheck) and
// is ignored when the caller only wanted to refresh what it already shows.
export const MISSING_LATEST = { FAIL: 'fail', IGNORE: 'ignore' } as const
type MissingLatest = (typeof MISSING_LATEST)[keyof typeof MISSING_LATEST]

export function useTopicLatestDraft({
  isActive,
  loadLatest,
  reportFailure,
}: {
  isActive: () => boolean
  loadLatest: () => Promise<TopicDraftView | undefined>
  reportFailure: (error: unknown) => void
}) {
  const [isReloadingLatest, setIsReloadingLatest] = useState(false)

  const reload = useCallback(
    async (
      onLoaded: (latest: TopicDraftView) => void,
      missing: MissingLatest
    ) => {
      setIsReloadingLatest(true)
      try {
        const latest = await loadLatest()
        if (!isActive()) return
        if (!latest) {
          if (missing === MISSING_LATEST.FAIL) {
            throw new LearningApiError(
              'Topic draft is unavailable.',
              'NOT_FOUND'
            )
          }
          return
        }
        onLoaded(latest)
      } catch (error: unknown) {
        reportFailure(error)
      } finally {
        if (isActive()) setIsReloadingLatest(false)
      }
    },
    [isActive, loadLatest, reportFailure]
  )

  return { isReloadingLatest, reload }
}
