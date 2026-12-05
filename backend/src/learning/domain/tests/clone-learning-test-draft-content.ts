import type { LearningDocument } from '../documents/learning-document.types';
import { QUESTION_TYPE } from '../enums/question-type';
import type {
  LearningTestDraftContent,
  LearningTestDraftQuestion,
} from './learning-test-content.types';

type IdMap = ReadonlyMap<string, string>;

function createIdMap(ids: readonly string[], createId: () => string): IdMap {
  return new Map([...new Set(ids)].map((id) => [id, createId()]));
}

function remapId(id: string, ids: IdMap): string {
  return ids.get(id) ?? id;
}

function remapGapReferences(document: LearningDocument, gapIds: IdMap): LearningDocument {
  return {
    ...document,
    content: document.content.map((block) => ({
      ...block,
      content: block.content.map((node) =>
        node.type === 'gap' ? { ...node, gapId: remapId(node.gapId, gapIds) } : node,
      ),
    })),
  };
}

function cloneQuestion(
  question: LearningTestDraftQuestion,
  createId: () => string,
): LearningTestDraftQuestion {
  const questionId = createId();
  switch (question.kind) {
    case QUESTION_TYPE.SINGLE_CHOICE: {
      const optionIds = createIdMap(
        question.options.map((option) => option.optionId),
        createId,
      );
      return {
        ...question,
        questionId,
        options: question.options.map((option) => ({
          ...option,
          optionId: remapId(option.optionId, optionIds),
        })),
        solution: {
          correctOptionId:
            question.solution.correctOptionId === null
              ? null
              : remapId(question.solution.correctOptionId, optionIds),
        },
      };
    }
    case QUESTION_TYPE.MULTIPLE_CHOICE: {
      const optionIds = createIdMap(
        question.configuration.options.map((option) => option.optionId),
        createId,
      );
      return {
        ...question,
        questionId,
        configuration: {
          options: question.configuration.options.map((option) => ({
            ...option,
            optionId: remapId(option.optionId, optionIds),
          })),
        },
        solution: {
          correctOptionIds: question.solution.correctOptionIds.map((id) => remapId(id, optionIds)),
        },
      };
    }
    case QUESTION_TYPE.TEXT:
      return { ...question, questionId };
    case QUESTION_TYPE.GAPS: {
      const gapIds = createIdMap(
        question.configuration.gaps.map((gap) => gap.gapId),
        createId,
      );
      const optionIdsByGap = new Map<string, IdMap>();
      for (const gap of question.configuration.gaps) {
        if (gap.mode === 'SELECT') {
          optionIdsByGap.set(
            gap.gapId,
            createIdMap(
              gap.options.map((option) => option.optionId),
              createId,
            ),
          );
        }
      }
      return {
        ...question,
        questionId,
        prompt: remapGapReferences(question.prompt, gapIds),
        configuration: {
          gaps: question.configuration.gaps.map((gap) => {
            const gapId = remapId(gap.gapId, gapIds);
            if (gap.mode === 'TEXT') return { ...gap, gapId };
            const optionIds = optionIdsByGap.get(gap.gapId) ?? new Map<string, string>();
            return {
              ...gap,
              gapId,
              options: gap.options.map((option) => ({
                ...option,
                optionId: remapId(option.optionId, optionIds),
              })),
            };
          }),
        },
        solution: {
          gaps: question.solution.gaps.map((gap) => {
            const gapId = remapId(gap.gapId, gapIds);
            if (gap.mode === 'TEXT') return { ...gap, gapId };
            const optionIds = optionIdsByGap.get(gap.gapId) ?? new Map<string, string>();
            return {
              ...gap,
              gapId,
              correctOptionId:
                gap.correctOptionId === null ? null : remapId(gap.correctOptionId, optionIds),
            };
          }),
        },
      };
    }
    case QUESTION_TYPE.MATCHING: {
      const leftIds = createIdMap(
        question.configuration.left.map((element) => element.elementId),
        createId,
      );
      const rightIds = createIdMap(
        question.configuration.right.map((element) => element.elementId),
        createId,
      );
      return {
        ...question,
        questionId,
        configuration: {
          left: question.configuration.left.map((element) => ({
            ...element,
            elementId: remapId(element.elementId, leftIds),
          })),
          right: question.configuration.right.map((element) => ({
            ...element,
            elementId: remapId(element.elementId, rightIds),
          })),
        },
        solution: {
          pairs: question.solution.pairs.map((pair) => ({
            leftId: remapId(pair.leftId, leftIds),
            rightId: remapId(pair.rightId, rightIds),
          })),
        },
      };
    }
  }
}

export function cloneLearningTestDraftContent(
  content: LearningTestDraftContent,
  createId: () => string,
): LearningTestDraftContent {
  return {
    ...content,
    groups: content.groups.map((group) => ({
      ...group,
      groupId: createId(),
      questions: group.questions.map((question) => cloneQuestion(question, createId)),
    })),
  };
}
