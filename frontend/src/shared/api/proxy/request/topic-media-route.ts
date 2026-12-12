import { HTTP_METHODS } from '@/shared/api/http-methods'

export const TOPIC_MEDIA_TICKET = {
  REQUEST_HEADER: 'x-learning-topic-ticket',
  FORWARDED_HEADER: 'X-Learning-Topic-Ticket',
  MAX_LENGTH: 4_096,
} as const

// Matches only `GET learning/topics/:topicId/media/:assetId`.
export function isTopicMediaRead(
  method: string,
  path: readonly string[]
): boolean {
  const [scope, resource, topicId, media, assetId, ...rest] = path
  return [
    method === HTTP_METHODS.GET,
    scope === 'learning',
    resource === 'topics',
    Boolean(topicId),
    media === 'media',
    Boolean(assetId),
    rest.length === 0,
  ].every(Boolean)
}
