import type { ContentKind, ContentReference } from './content-reference.model'

/** Query parameter of `/topics/:topicId` naming the exercise to open and highlight (AM3-F3). */
export const HIGHLIGHT_EXERCISE_QUERY_PARAM = 'exercise'

const REVIEW_SEGMENTS = { test: 'tests', topic: 'topics' } as const satisfies Record<
  ContentKind,
  string
>

/**
 * Router navigation state that carries the optional review reason from Find content to a review
 * page (ARCHITECTURE.md §5.2). The reason never goes into the URL.
 */
export type ReviewNavigationState = { reviewReason?: string }

export type ReviewNavigation = {
  commands: readonly string[]
  queryParams: Record<string, string>
}

/** `/tests/:testId` or `/topics/:topicId`, plus `?exercise=` for an exercise link. */
export function reviewNavigation(reference: ContentReference): ReviewNavigation {
  const queryParams: Record<string, string> =
    reference.exerciseId === undefined
      ? {}
      : { [HIGHLIGHT_EXERCISE_QUERY_PARAM]: reference.exerciseId }
  return { commands: ['/', REVIEW_SEGMENTS[reference.kind], reference.id], queryParams }
}

/** Navigation state for a submitted reason; a blank reason sends no state. */
export function reviewNavigationState(reason: string): ReviewNavigationState {
  const reviewReason = reason.trim()
  return reviewReason.length === 0 ? {} : { reviewReason }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** The submitted reason from navigation state, or `null` when there is none. */
export function readReviewReason(state: unknown): string | null {
  if (!isRecord(state)) return null
  const reason = state['reviewReason']
  if (typeof reason !== 'string') return null
  const trimmed = reason.trim()
  return trimmed.length === 0 ? null : trimmed
}

/** "Find content" page: the target of the review pages' link back to search. */
export const FIND_CONTENT_PATH = '/'
