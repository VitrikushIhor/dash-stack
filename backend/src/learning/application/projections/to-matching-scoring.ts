import type {
  MatchingDraftContent,
  MatchingScoringQuestion,
} from '../../domain/questions/matching.types';

export function toMatchingScoring(question: MatchingDraftContent): MatchingScoringQuestion {
  return {
    questionId: question.questionId,
    kind: question.kind,
    leftIds: question.configuration.left.map(({ elementId }) => elementId),
    rightIds: question.configuration.right.map(({ elementId }) => elementId),
    pairs: question.solution.pairs,
  };
}
