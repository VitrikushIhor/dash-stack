import { learningAuthoringApi } from './test/authoring-api'
import { learningPlayerApi } from './test/player-api'
import { learningTopicCatalogApi } from './topic/catalog-api'
import { learningTopicPlayerApi } from './topic/player-api'

export { LearningApiError } from './graphql'
export type { LearningAnswer } from '../model/learning-answer'

export const learningApi = {
  ...learningAuthoringApi,
  ...learningPlayerApi,
  ...learningTopicPlayerApi,
  ...learningTopicCatalogApi,
}
