import {
  LEARNING_DOCUMENT_NODE_TYPE,
  type GapLearningDocument,
  type GapPromptBlock,
  type GapPromptParagraph,
} from '../documents/learning-document.types';
import { GAP_MODE } from '../enums/gap-mode';
import { QUESTION_TYPE } from '../enums/question-type';
import type { GapDefinition, GapSolution, GapsDraftContent } from '../questions/gaps.types';
import type { MatchingDraftContent } from '../questions/matching.types';
import type { MultipleChoiceDraftContent } from '../questions/multiple-choice.types';
import type { SingleChoiceDraftContent } from '../questions/single-choice.types';
import type {
  LearningTestDraftContent,
  LearningTestDraftQuestion,
} from './learning-test-content.types';

type IdMap = ReadonlyMap<string, string>;
type CreateId = () => string;

const EMPTY_ID_MAP: IdMap = new Map<string, string>();

function createIdMap(ids: readonly string[], createId: CreateId): IdMap {
  return new Map([...new Set(ids)].map((id) => [id, createId()]));
}

function remapId(id: string, ids: IdMap): string {
  return ids.get(id) ?? id;
}

function remapOptionalId(id: string | null, ids: IdMap): string | null {
  return id === null ? null : remapId(id, ids);
}

function remapGapParagraph(paragraph: GapPromptParagraph, gapIds: IdMap): GapPromptParagraph {
  return {
    ...paragraph,
    content: paragraph.content.map((node) =>
      node.type === LEARNING_DOCUMENT_NODE_TYPE.GAP
        ? { ...node, gapId: remapId(node.gapId, gapIds) }
        : node,
    ),
  };
}

function remapGapBlock(block: GapPromptBlock, gapIds: IdMap): GapPromptBlock {
  if (block.type === LEARNING_DOCUMENT_NODE_TYPE.PARAGRAPH) {
    return remapGapParagraph(block, gapIds);
  }
  return {
    ...block,
    content: block.content.map((item) => ({
      ...item,
      content: item.content.map((paragraph) => remapGapParagraph(paragraph, gapIds)),
    })),
  };
}

function remapGapReferences(document: GapLearningDocument, gapIds: IdMap): GapLearningDocument {
  return { ...document, content: document.content.map((block) => remapGapBlock(block, gapIds)) };
}

function cloneSingleChoice(
  question: SingleChoiceDraftContent,
  questionId: string,
  createId: CreateId,
): SingleChoiceDraftContent {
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
    solution: { correctOptionId: remapOptionalId(question.solution.correctOptionId, optionIds) },
  };
}

function cloneMultipleChoice(
  question: MultipleChoiceDraftContent,
  questionId: string,
  createId: CreateId,
): MultipleChoiceDraftContent {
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

function selectOptionIdsByGap(
  gaps: readonly GapDefinition[],
  createId: CreateId,
): ReadonlyMap<string, IdMap> {
  const optionIdsByGap = new Map<string, IdMap>();
  for (const gap of gaps) {
    if (gap.mode === GAP_MODE.SELECT) {
      const optionIds = createIdMap(
        gap.options.map((option) => option.optionId),
        createId,
      );
      optionIdsByGap.set(gap.gapId, optionIds);
    }
  }
  return optionIdsByGap;
}

function cloneGapDefinition(
  gap: GapDefinition,
  gapIds: IdMap,
  optionIdsByGap: ReadonlyMap<string, IdMap>,
): GapDefinition {
  const gapId = remapId(gap.gapId, gapIds);
  if (gap.mode === GAP_MODE.TEXT) return { ...gap, gapId };
  const optionIds = optionIdsByGap.get(gap.gapId) ?? EMPTY_ID_MAP;
  return {
    ...gap,
    gapId,
    options: gap.options.map((option) => ({
      ...option,
      optionId: remapId(option.optionId, optionIds),
    })),
  };
}

function cloneGapSolution(
  gap: GapSolution,
  gapIds: IdMap,
  optionIdsByGap: ReadonlyMap<string, IdMap>,
): GapSolution {
  const gapId = remapId(gap.gapId, gapIds);
  if (gap.mode === GAP_MODE.TEXT) return { ...gap, gapId };
  const optionIds = optionIdsByGap.get(gap.gapId) ?? EMPTY_ID_MAP;
  return { ...gap, gapId, correctOptionId: remapOptionalId(gap.correctOptionId, optionIds) };
}

function cloneGaps(
  question: GapsDraftContent,
  questionId: string,
  createId: CreateId,
): GapsDraftContent {
  const { gaps } = question.configuration;
  const gapIds = createIdMap(
    gaps.map((gap) => gap.gapId),
    createId,
  );
  const optionIdsByGap = selectOptionIdsByGap(gaps, createId);
  return {
    ...question,
    questionId,
    prompt: remapGapReferences(question.prompt, gapIds),
    configuration: {
      gaps: gaps.map((gap) => cloneGapDefinition(gap, gapIds, optionIdsByGap)),
    },
    solution: {
      gaps: question.solution.gaps.map((gap) => cloneGapSolution(gap, gapIds, optionIdsByGap)),
    },
  };
}

function cloneMatching(
  question: MatchingDraftContent,
  questionId: string,
  createId: CreateId,
): MatchingDraftContent {
  const { left, right } = question.configuration;
  const leftIds = createIdMap(
    left.map((element) => element.elementId),
    createId,
  );
  const rightIds = createIdMap(
    right.map((element) => element.elementId),
    createId,
  );
  return {
    ...question,
    questionId,
    configuration: {
      left: left.map((element) => ({ ...element, elementId: remapId(element.elementId, leftIds) })),
      right: right.map((element) => ({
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

function cloneQuestion(
  question: LearningTestDraftQuestion,
  createId: CreateId,
): LearningTestDraftQuestion {
  const questionId = createId();
  switch (question.kind) {
    case QUESTION_TYPE.SINGLE_CHOICE:
      return cloneSingleChoice(question, questionId, createId);
    case QUESTION_TYPE.MULTIPLE_CHOICE:
      return cloneMultipleChoice(question, questionId, createId);
    case QUESTION_TYPE.TEXT:
      return { ...question, questionId };
    case QUESTION_TYPE.GAPS:
      return cloneGaps(question, questionId, createId);
    case QUESTION_TYPE.MATCHING:
      return cloneMatching(question, questionId, createId);
  }
}

export function cloneLearningTestDraftContent(
  content: LearningTestDraftContent,
  createId: CreateId,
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
