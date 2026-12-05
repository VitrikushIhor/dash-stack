import { learningAuthoringApi } from './learning-authoring-api'
import { learningPlayerApi } from './learning-player-api'

export { LearningApiError } from './graphql-client'
export type { LearningAnswer } from './learning-types'

export const learningApi = {
  ...learningAuthoringApi,
  ...learningPlayerApi,
}
