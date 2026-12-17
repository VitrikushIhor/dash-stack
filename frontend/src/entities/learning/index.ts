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
  isLearningOpeningExpired,
  isLearningReceiptExpired,
  isLearningTestCopySourceConflict,
  learningErrorMessage,
} from './model/learning-errors'
export {
  CHOICE_OPTION_LIMITS,
  GAP_LIMITS,
  GAP_MODE,
  INLINE_MARK,
  MATCHING_DEFAULT_PROMPT,
  MATCHING_LIMITS,
  MATCHING_SIDE,
  QUESTION_KIND,
  MAX_LEARNING_GROUPS,
  MAX_LEARNING_QUESTIONS,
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
export { LEARNING_TEST_VISIBILITY_LABEL } from './model/learning-test-visibility'
export type { LearningTestVisibility } from './model/learning-test-visibility'
export {
  MAX_TEXT_ANSWER_ALTERNATIVES,
  MAX_TEXT_ANSWER_GRAPHEMES,
  countTextAnswerGraphemes,
  hasAnswerValue,
  isPersistableTextAnswer,
  readAnswerMap,
  readAnswerValue,
} from './model/learning-text-answer'
export {
  MAX_TOPIC_MATERIAL_IMAGE_INSERTIONS,
  learningTopicDraftContentSchema,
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
  TOPIC_EXERCISE_STATUS,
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
export type {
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
export { LearningApiError, learningApi } from './api/learning-api'
export type {
  LearningTestCopySnapshot,
  LearningTestCopySourceEnglishLevelFilter,
  LearningTestCopySourceSort,
  LearningTopicDeletionChoice,
  LearningTopicExerciseRemovalChoice,
} from './api/graphql'
export { learningMediaApi } from './api/media/media-api'
export {
  LEARNING_MEDIA_MIME_TYPES,
  type UploadedLearningMedia,
} from './model/schemas/learning-media.schema'
export { pluralizeCount } from './lib/pluralize-count'
export { learningQueryKeys } from './api/learning-query-keys'
export type { LearningSourceAttribution as LearningSourceAttributionData } from './model/schemas/learning-source-attribution.schema'
export type { LearningAnswer } from './api/learning-api'
export { learningOwnedTopicLibraryApi } from './api/topic/owned-library-api'
export { useLearningOwnedTestLibrary } from './api/queries/use-learning-owned-test-library'
export { useLearningOwnedTopicLibrary } from './api/queries/use-learning-owned-topic-library'
export { useLearningTestCatalog } from './api/queries/use-learning-test-catalog'
export { useLearningTestCopySources } from './api/queries/use-learning-test-copy-sources'
export { useLearningTestDraft } from './api/queries/use-learning-test-draft'
export { useLearningTestResult } from './api/queries/use-learning-test-result'
export { useLearningTopicCatalog } from './api/queries/use-learning-topic-catalog'
export { useLearningTopicDraft } from './api/queries/use-learning-topic-draft'
export { topicAuthoringApi } from './api/topic/authoring-api'
export { learningTopicPlayerApi } from './api/topic/player-api'
export { useLearningConfirmation } from './model/use-learning-confirmation'
export type { RequestLearningConfirmation } from './model/use-learning-confirmation'
export { useLearningExpiry } from './model/use-learning-expiry'
export { useLearningNavigationWarning } from './model/use-learning-navigation-warning'
export { useLearningPageLifetime } from './model/use-learning-page-lifetime'
export {
  INLINE_MARK_LABEL,
  INLINE_MARK_ORDER,
  INLINE_MARK_TAG,
  inlineMarkForTagName,
} from './ui/inline-mark-tags'
export type { InlineMarkType } from './ui/inline-mark-tags'
export { LearningConfirmationDialog } from './ui/learning-confirmation-dialog'
export { LearningFormattedLabel } from './ui/learning-formatted-label'
export { LearningSignInState } from './ui/learning-sign-in-state'
export { LearningSourceAttribution } from './ui/learning-source-attribution'
export { LearningTestResult } from './ui/learning-test-result'
export { LearningTopicMaterials } from './ui/learning-topic-materials'
export {
  LearningVisibilityControl,
  VISIBILITY_CONTROL_LAYOUT,
} from './ui/learning-visibility-control'
export { LearningCatalogSkeleton } from './ui/learning-catalog-skeleton'
export { LearningCatalogPageSkeleton } from './ui/learning-catalog-page-skeleton'
export {
  LearningLevelPill,
  toLearningEnglishLevel,
} from './ui/learning-level-pill'
export { LearningPageHeader } from './ui/learning-page-header'
export { LearningErrorState } from './ui/learning-error-state'
export {
  LEARNING_STATE_CARD_HEADING,
  LEARNING_STATE_CARD_VARIANT,
  LearningStateCard,
} from './ui/learning-state-card'
export { LearningPointsPill } from './ui/learning-points-pill'
export { LearningSectionCard } from './ui/learning-section-card'
export {
  LEARNING_PILL_TONE,
  LearningStatusPill,
} from './ui/learning-status-pill'
export type { LearningPillTone } from './ui/learning-status-pill'
export { LearningQuestionSkeleton } from './ui/learning-question-skeleton'
