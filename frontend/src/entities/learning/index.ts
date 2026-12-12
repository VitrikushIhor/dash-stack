export { moveLearningItem } from './lib/move-learning-item'
export { observeLearningOpening } from './lib/observe-learning-opening'
export { createPlaceholderValue } from './lib/select-placeholder-value'
export {
  CATALOG_LEVEL_FILTERS,
  CATALOG_NO_LEVEL,
  CATALOG_PAGING,
  CATALOG_SORT,
  CATALOG_SORTS,
  clampOwnedLibraryPage,
} from './model/learning-catalog-filters'
export type {
  LearningCatalogEnglishLevel,
  LearningCatalogFilters,
  LearningCatalogSort,
  LearningOwnedLibraryFilters,
} from './model/learning-catalog-filters'
export {
  applyGapPromptEdit,
  createEmptyDraft,
  createEmptyGapsQuestion,
  createEmptyGroup,
  createEmptyMatchingElement,
  createEmptyMatchingQuestion,
  createEmptyMultipleChoiceQuestion,
  createEmptyOption,
  createEmptyOptions,
  createEmptyQuestion,
  createEmptyTextQuestion,
  documentFromText,
  duplicateGroup,
  duplicateQuestion,
  insertGapPlaceholder,
  parseGapPrompt,
  renderGapPrompt,
  textFromDocument,
  visibleTextFromDocument,
} from './model/learning-content'
export {
  gapIdsFromDocument,
  learningDraftSchema,
  learningResultSchema,
  playerContentSchema,
} from './model/learning-content.schema'
export type {
  LearningDocument,
  LearningDraft,
  LearningQuestion,
} from './model/learning-content.schema'
export { LEARNING_ENGLISH_LEVELS } from './model/learning-english-level'
export {
  isDefinitiveLearningFailure,
  isLearningAccessDenied,
  isLearningOpeningTicketExpired,
  isLearningOperationTerminal,
  isLearningReceiptExpired,
  isLearningTestCopySourceConflict,
  learningErrorMessage,
} from './model/learning-errors'
export {
  CHOICE_OPTION_LIMITS,
  GAP_LIMITS,
  GAP_MODE,
  INLINE_MARK,
  LEARNING_TEXT_LIMITS,
  MATCHING_DEFAULT_PROMPT,
  MATCHING_LIMITS,
  MATCHING_SIDE,
  QUESTION_KIND,
} from './model/learning-question-constants'
export {
  assignMatchingPair,
  convertQuestionKind,
  hasTypeSpecificContent,
  isQuestionKind,
  removeLearningOption,
  removeMatchingElement,
  updateMatchingSide,
} from './model/learning-question-editing'
export {
  buildLearningTestHref,
  buildLearningTestResultHref,
} from './model/learning-result-route'
export {
  LEARNING_TEST_VISIBILITY,
  LEARNING_TEST_VISIBILITY_LABEL,
} from './model/learning-test-visibility'
export type { LearningTestVisibility } from './model/learning-test-visibility'
export {
  MAX_TEXT_ANSWER_ALTERNATIVES,
  MAX_TEXT_ANSWER_GRAPHEMES,
  countTextAnswerGraphemes,
  hasAnswerValue,
  isPersistableTextAnswer,
  normalizeTextAnswer,
  readAnswerMap,
  readAnswerValue,
} from './model/learning-text-answer'
export {
  MAX_TOPIC_MATERIAL_IMAGE_INSERTIONS,
  learningTopicDraftContentSchema,
  learningTopicDraftSchema,
} from './model/learning-topic-content.schema'
export type {
  LearningMaterialBlock,
  LearningMaterialDocument,
  LearningMaterialInlineNode,
  LearningTopicDraft,
  LearningTopicDraftContent,
} from './model/learning-topic-content.schema'
export {
  TOPIC_DELETION_CHOICE,
  isTopicDeletionChoice,
} from './model/learning-topic-deletion'
export type { TopicDeletionChoice } from './model/learning-topic-deletion'
export {
  TOPIC_EXERCISE_REMOVAL,
  TOPIC_EXERCISE_REMOVAL_KIND,
  TOPIC_EXERCISE_REMOVAL_RESULT,
  TOPIC_EXERCISE_REMOVAL_RESULTS,
  TOPIC_EXERCISE_STATUS,
  TOPIC_EXERCISE_STATUSES,
  canRemoveTopicExercise,
  canRestoreTopicExercise,
  isPublishedTopicExercise,
  topicExerciseRemovalCopy,
  topicExerciseRemovalKind,
  topicExerciseStatusLabel,
} from './model/learning-topic-exercise'
export type {
  TopicExerciseRemovalChoice,
  TopicExerciseRemovalResult,
  TopicExerciseState,
} from './model/learning-topic-exercise'
export {
  getLearningTopicExerciseOrder,
  moveLearningTopicExercise,
} from './model/learning-topic-exercise-order'
export { learningTopicPlayerContentSchema } from './model/learning-topic-player.schema'
export type {
  LearningMaterialBlock as LearningTopicPlayerMaterialBlock,
  LearningMaterialInlineNode as LearningTopicPlayerMaterialInlineNode,
  LearningMaterialList,
  LearningTopicPlayerContent,
  LearningTopicPlayerExercise,
} from './model/learning-topic-player.schema'
export { parseLearningMaterialClipboard } from './model/parse-learning-material-clipboard'
export { validatePublishableContent } from './model/validate-learning-publication'
export type {
  GapPromptParagraph,
  LearningAnswerValue,
  LearningGroup,
  LearningInlineMark,
  LearningPlayerContent,
  LearningResult,
  LearningTextNode,
} from './model/learning-content'
