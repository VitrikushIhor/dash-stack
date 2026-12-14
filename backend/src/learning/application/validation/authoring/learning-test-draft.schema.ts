import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import type {
  LearningTestDraftContent,
  LearningTestDraftQuestion,
} from '../../../domain/tests/learning-test-content.types';
import { parseSingleChoiceDraft } from './single-choice-draft.schema';
import { parseLearningDocument } from '../learning-document.schema';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { validateLearningTestContentLimits } from '../../../domain/tests/validate-learning-test-content-limits';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { parseTextQuestionDraft } from './text-question-draft.schema';
import { parseMultipleChoiceDraft } from './multiple-choice-draft.schema';
import { isPersistableText } from '../is-persistable-text';
import { parseGapsQuestionDraft } from './gaps-question-draft.schema';
import { parseMatchingQuestionDraft } from './matching-question-draft.schema';

const MAX_GROUPS = 20;
const MAX_QUESTIONS = 100;

const groupSchema = z
  .object({
    groupId: z.string().refine((id) => id.trim().length > 0),
    title: z.string(),
    instruction: z.unknown(),
    material: z.unknown(),
    questions: z.array(z.unknown()).max(MAX_QUESTIONS),
  })
  .strict();

const testDraftSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    groups: z.array(groupSchema).max(MAX_GROUPS),
  })
  .strict();

export function parseLearningTestDraft(input: unknown): LearningTestDraftContent {
  const parsed = testDraftSchema.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_TEST_DRAFT);
  }
  if (
    !isPersistableText(parsed.data.title) ||
    !isPersistableText(parsed.data.description) ||
    parsed.data.groups.some(
      (group) => !isPersistableText(group.groupId) || !isPersistableText(group.title),
    )
  ) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  }

  const questionIds = new Set<string>();
  const groupIds = new Set<string>();
  let questionCount = 0;

  const groups = parsed.data.groups.map((group) => {
    if (groupIds.has(group.groupId)) {
      throw new BadRequestException(LEARNING_ERRORS.DUPLICATE_GROUP_ID);
    }
    groupIds.add(group.groupId);

    questionCount += group.questions.length;
    if (questionCount > MAX_QUESTIONS) {
      throw new BadRequestException(LEARNING_ERRORS.QUESTIONS_LIMIT_EXCEEDED);
    }

    const questions = group.questions.map((inputQuestion) => {
      const inputRecord = z.record(z.string(), z.unknown()).safeParse(inputQuestion);
      let question: LearningTestDraftQuestion;
      if (inputRecord.success && inputRecord.data.kind === QUESTION_TYPE.TEXT) {
        question = parseTextQuestionDraft(inputQuestion);
      } else if (inputRecord.success && inputRecord.data.kind === QUESTION_TYPE.MULTIPLE_CHOICE) {
        question = parseMultipleChoiceDraft(inputQuestion);
      } else if (inputRecord.success && inputRecord.data.kind === QUESTION_TYPE.GAPS) {
        question = parseGapsQuestionDraft(inputQuestion);
      } else if (inputRecord.success && inputRecord.data.kind === QUESTION_TYPE.MATCHING) {
        question = parseMatchingQuestionDraft(inputQuestion);
      } else {
        question = parseSingleChoiceDraft(inputQuestion);
      }
      if (questionIds.has(question.questionId)) {
        throw new BadRequestException(LEARNING_ERRORS.DUPLICATE_QUESTION_ID);
      }
      questionIds.add(question.questionId);
      return question;
    });

    return {
      groupId: group.groupId,
      title: group.title,
      instruction: parseLearningDocument(group.instruction),
      material: parseLearningDocument(group.material),
      questions,
    };
  });

  const draft: LearningTestDraftContent = {
    schemaVersion: parsed.data.schemaVersion,
    title: parsed.data.title,
    description: parsed.data.description,
    groups,
  };
  validateLearningTestContentLimits(draft);
  return draft;
}
