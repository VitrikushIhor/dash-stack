export type {
  LearningDraft,
  LearningGroup,
  LearningQuestion,
  LearningPlayerContent,
  LearningResult,
  LearningDocument,
  LearningInlineMark,
  LearningTextNode,
  GapPromptParagraph,
} from './learning-content.schema'
export { gapIdsFromDocument } from './learning-content.schema'
export type { LearningAnswerValue } from './learning-text-answer'
export {
  createEmptyOption,
  createEmptyOptions,
  documentFromText,
  textFromDocument,
  visibleTextFromDocument,
} from './learning-document-text'
export {
  applyGapPromptEdit,
  insertGapPlaceholder,
  parseGapPrompt,
  renderGapPrompt,
  stripGapNodes,
} from './learning-gap-prompt'
export {
  createEmptyDraft,
  createEmptyGapsQuestion,
  createEmptyGroup,
  createEmptyMatchingConfiguration,
  createEmptyMatchingElement,
  createEmptyMatchingQuestion,
  createEmptyMultipleChoiceQuestion,
  createEmptyQuestion,
  createEmptyTextQuestion,
} from './learning-question-factories'
export { duplicateGroup, duplicateQuestion } from './learning-duplication'
