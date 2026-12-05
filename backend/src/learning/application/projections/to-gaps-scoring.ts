import type { PublishedGapsContent, GapsScoringQuestion } from '../../domain/questions/gaps.types';

export function toGapsScoring(question: PublishedGapsContent): GapsScoringQuestion {
  return {
    questionId: question.questionId,
    kind: question.kind,
    configuration: {
      gaps: question.configuration.gaps.map((gap) =>
        gap.mode === 'TEXT'
          ? { gapId: gap.gapId, mode: gap.mode }
          : {
              gapId: gap.gapId,
              mode: gap.mode,
              optionIds: gap.options.map(({ optionId }) => optionId),
            },
      ),
    },
    solution: question.solution,
  };
}
