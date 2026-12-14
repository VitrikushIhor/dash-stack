import { toLearningTestResult } from '../../../../application/projections/player/to-learning-test-result';
import { QUESTION_TYPE } from '../../../../domain/enums/question-type';
import type { LearningDocument } from '../../../../domain/documents/learning-document.types';
import type { LearningTestPlayerContent } from '../../../../application/dto/player/learning-test-player-content';
import type { PublishedLearningTestContent } from '../../../../domain/tests/learning-test-content.types';

function document(text = ''): LearningDocument {
  return {
    schemaVersion: 1,
    type: 'doc' as const,
    content: [
      { type: 'paragraph' as const, content: text ? [{ type: 'text' as const, text }] : [] },
    ],
  };
}

describe('toLearningTestResult', () => {
  it('should_return_the_persisted_player_presentation_without_recomputing_matching_order', () => {
    const playerContent: LearningTestPlayerContent = {
      schemaVersion: 1 as const,
      title: 'Matching',
      description: '',
      groups: [
        {
          groupId: 'group-1',
          title: '',
          instruction: document(),
          material: document(),
          questions: [
            {
              questionId: 'q1',
              kind: QUESTION_TYPE.MATCHING,
              prompt: document(),
              configuration: {
                left: [{ elementId: 'l1', label: document('left') }],
                right: [
                  { elementId: 'r2', label: document('second') },
                  { elementId: 'r1', label: document('first') },
                ],
              },
            },
          ],
        },
      ],
    };

    const result = toLearningTestResult({
      attemptId: 'attempt-1',
      resultCapability: null,
      submittedAt: new Date(1),
      expiresAt: new Date(2),
      playerContent,
      evaluation: {
        score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
        questions: [
          {
            questionId: 'q1',
            kind: QUESTION_TYPE.MATCHING,
            pairs: [
              {
                leftId: 'l1',
                selectedRightId: 'r1',
                correctRightId: 'r1',
                isCorrect: true,
                earnedPoints: 1,
                maxPoints: 1,
              },
            ],
            earnedPoints: 1,
            maxPoints: 1,
          },
        ],
      },
      publishedContent: {
        schemaVersion: 1,
        title: 'Matching',
        description: '',
        groups: [
          {
            groupId: 'group-1',
            title: '',
            instruction: document(),
            material: document(),
            questions: [
              {
                questionId: 'q1',
                kind: QUESTION_TYPE.MATCHING,
                prompt: document(),
                configuration: {
                  left: [{ elementId: 'l1', label: document('left') }],
                  right: [{ elementId: 'r1', label: document('first') }],
                },
                solution: { pairs: [{ leftId: 'l1', rightId: 'r1' }] },
                explanation: document('Correct'),
              },
            ],
          },
        ],
      } satisfies PublishedLearningTestContent,
    });

    expect(result.content).toEqual(playerContent);
    expect(result.questions[0]?.explanation).toEqual(document('Correct'));
  });
});
