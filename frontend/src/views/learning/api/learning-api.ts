import { learningAuthoringApi } from './learning-authoring-api'
import { learningPlayerApi } from './learning-player-api'
import { learningTopicCatalogApi } from './topic-catalog-api'
import { learningTopicPlayerApi } from './topic-player-api'

export { LearningApiError } from '@/shared/api/learning-graphql'
export type { LearningAnswer } from './learning-types'

export const learningApi = {
  ...learningAuthoringApi,
  ...learningPlayerApi,
  ...learningTopicPlayerApi,
  ...learningTopicCatalogApi,
}
