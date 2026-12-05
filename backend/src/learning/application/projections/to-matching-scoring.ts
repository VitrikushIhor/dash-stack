import type {
  PublishedMatchingContent,
  MatchingScoringQuestion,
} from '../../domain/questions/matching.types';

export function toMatchingScoring(question: PublishedMatchingContent): MatchingScoringQuestion {
  return {
    questionId: question.questionId,
    kind: question.kind,
    leftIds: question.configuration.left.map(({ elementId }) => elementId),
    rightIds: question.configuration.right.map(({ elementId }) => elementId),
    pairs: question.solution.pairs,
  };
}
