/** States of a content image in a review (m04, m07): loading, unavailable, or shown. */
export const REVIEW_MEDIA_STATUSES = ['loading', 'unavailable', 'ready'] as const

export type ReviewMediaStatus = (typeof REVIEW_MEDIA_STATUSES)[number]
