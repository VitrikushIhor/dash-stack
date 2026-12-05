import { type PublishedLearningTestContent } from '../../domain/tests/learning-test-content.types';
import { type LearningTestPlayerContent } from '../dto/learning-test-player-content';
import { toSingleChoicePlayer } from './to-single-choice-player';

export function toLearningTestPlayer(
  test: PublishedLearningTestContent,
): LearningTestPlayerContent {
  return {
    schemaVersion: test.schemaVersion,
    title: test.title,
    description: test.description,
    groups: test.groups.map((group) => ({
      groupId: group.groupId,
      title: group.title,
      instruction: group.instruction,
      material: group.material,
      questions: group.questions.map(toSingleChoicePlayer),
    })),
  };
}
