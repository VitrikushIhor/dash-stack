import { type PublishedLearningTestContent } from '../../domain/tests/learning-test-content.types';
import { type LearningTestPlayerContent } from '../dto/learning-test-player-content';
import { toSingleChoicePlayer } from './to-single-choice-player';
import { toTextQuestionPlayer } from './to-text-question-player';
import { QUESTION_TYPE } from '../../domain/enums/question-type';
import { toMultipleChoicePlayer } from './to-multiple-choice-player';
import { toGapsPlayer } from './to-gaps-player';
import { toMatchingPlayer } from './to-matching-player';

export function toLearningTestPlayer(
  test: PublishedLearningTestContent,
  presentationSeed = 'learning-test-default-presentation',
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
      questions: group.questions.map((question) => {
        switch (question.kind) {
          case QUESTION_TYPE.SINGLE_CHOICE:
            return toSingleChoicePlayer(question);
          case QUESTION_TYPE.MULTIPLE_CHOICE:
            return toMultipleChoicePlayer(question);
          case QUESTION_TYPE.TEXT:
            return toTextQuestionPlayer(question);
          case QUESTION_TYPE.GAPS:
            return toGapsPlayer(question);
          case QUESTION_TYPE.MATCHING:
            return toMatchingPlayer(question, presentationSeed);
        }
      }),
    })),
  };
}
