import type { PublishedGapsContent } from '../../domain/questions/gaps.types';
import type { GapsPlayerContent } from '../dto/player/learning-test-player-content';

export function toGapsPlayer(question: PublishedGapsContent): GapsPlayerContent {
  return {
    questionId: question.questionId,
    kind: question.kind,
    prompt: question.prompt,
    configuration: structuredClone(question.configuration),
  };
}
