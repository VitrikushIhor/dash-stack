import { runInNewContext } from 'node:vm';
import { InternalErrorException } from '../../../../common/exceptions/domain.exception';
import {
  parseStoredLearningAttemptEvaluation,
  toPrismaJson,
} from '../../../infrastructure/persistence/mappers/learning-attempt.persistence-mapper';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';

describe('toPrismaJson', () => {
  it('should_accept_plain_json_objects_from_a_different_runtime_realm', () => {
    const value: unknown = runInNewContext('({ nested: { answer: 1 } })');

    expect(toPrismaJson(value)).toEqual({ nested: { answer: 1 } });
  });

  it('should_reject_non_json_objects_instead_of_silently_serializing_them', () => {
    expect(() => toPrismaJson(new Date())).toThrow(InternalErrorException);
  });

  it('should_keep_special_object_keys_as_data_without_changing_the_object_prototype', () => {
    const value: unknown = JSON.parse('{"__proto__":{"polluted":true}}');

    const result = toPrismaJson(value);

    expect(JSON.stringify(result)).toBe('{"__proto__":{"polluted":true}}');
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  });
});

describe('parseStoredLearningAttemptEvaluation', () => {
  it('should_read_a_stored_text_answer_result_without_changing_the_snapshot', () => {
    const evaluation = {
      score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
      questions: [
        {
          questionId: 'q-text',
          kind: QUESTION_TYPE.TEXT,
          text: '  DO NOT  ',
          acceptedAnswers: ['do not', "don't"],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
      ],
    };

    expect(parseStoredLearningAttemptEvaluation(evaluation)).toEqual(evaluation);
  });

  it('should_round_trip_a_multiple_choice_result_and_its_exact_answer_sets', () => {
    const evaluation = {
      score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
      questions: [
        {
          questionId: 'q-multiple',
          kind: QUESTION_TYPE.MULTIPLE_CHOICE,
          selectedOptionIds: ['option-c', 'option-a'],
          correctOptionIds: ['option-a', 'option-c'],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
      ],
    };

    expect(parseStoredLearningAttemptEvaluation(toPrismaJson(evaluation))).toEqual(evaluation);
  });

  it('should_round_trip_an_unanswered_text_result', () => {
    const evaluation = {
      score: { earnedPoints: 0, maxPoints: 1, percentage: 0 },
      questions: [
        {
          questionId: 'q-text',
          kind: QUESTION_TYPE.TEXT,
          text: null,
          acceptedAnswers: ['answer'],
          isCorrect: false,
          earnedPoints: 0,
          maxPoints: 1,
        },
      ],
    };

    expect(parseStoredLearningAttemptEvaluation(toPrismaJson(evaluation))).toEqual(evaluation);
  });

  it('should_round_trip_mixed_gap_results_with_answer_snapshots', () => {
    const evaluation = {
      score: { earnedPoints: 1, maxPoints: 2, percentage: 50 },
      questions: [
        {
          questionId: 'q-gaps',
          kind: QUESTION_TYPE.GAPS,
          gaps: [
            {
              gapId: 'typed',
              mode: 'TEXT',
              text: ' WILL ',
              acceptedAnswers: ['will', 'shall'],
              isCorrect: true,
              earnedPoints: 1,
              maxPoints: 1,
            },
            {
              gapId: 'selected',
              mode: 'SELECT',
              selectedOptionId: null,
              correctOptionId: 'when',
              isCorrect: false,
              earnedPoints: 0,
              maxPoints: 1,
            },
          ],
          earnedPoints: 1,
          maxPoints: 2,
        },
      ],
    };

    expect(parseStoredLearningAttemptEvaluation(toPrismaJson(evaluation))).toEqual(evaluation);
  });

  it('should_round_trip_matching_result_units_and_selected_right_ids', () => {
    const evaluation = {
      score: { earnedPoints: 1, maxPoints: 2, percentage: 50 },
      questions: [
        {
          questionId: 'q-match',
          kind: QUESTION_TYPE.MATCHING,
          pairs: [
            {
              leftId: 'left-a',
              selectedRightId: 'right-a',
              correctRightId: 'right-a',
              isCorrect: true,
              earnedPoints: 1,
              maxPoints: 1,
            },
            {
              leftId: 'left-b',
              selectedRightId: null,
              correctRightId: 'right-b',
              isCorrect: false,
              earnedPoints: 0,
              maxPoints: 1,
            },
          ],
          earnedPoints: 1,
          maxPoints: 2,
        },
      ],
    };

    expect(parseStoredLearningAttemptEvaluation(toPrismaJson(evaluation))).toEqual(evaluation);
  });

  it('should_reject_a_stored_text_result_that_leaks_unknown_fields', () => {
    expect(() =>
      parseStoredLearningAttemptEvaluation({
        score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
        questions: [
          {
            questionId: 'q-text',
            kind: QUESTION_TYPE.TEXT,
            text: 'response',
            acceptedAnswers: ['answer'],
            isCorrect: true,
            earnedPoints: 1,
            maxPoints: 1,
            internalKey: 'private',
          },
        ],
      }),
    ).toThrow(LEARNING_ERRORS.INVALID_STORED_LEARNING_ATTEMPT);
  });
});
