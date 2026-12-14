import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { parseLearningTestDraft } from '../../../application/validation/authoring/learning-test-draft.schema';
import { validateLearningTestPublication } from '../../../domain/tests/validate-learning-test-publication';
import { countTextGraphemes } from '../../../domain/documents/count-text-graphemes';
import type { LearningDocument } from '../../../domain/documents/learning-document.types';

function document(text = ''): LearningDocument {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function payload(field: 'title' | 'description' | 'material', text: string) {
  return {
    schemaVersion: 1,
    title: field === 'title' ? text : 'Test',
    description: field === 'description' ? text : '',
    groups: [
      {
        groupId: 'g1',
        title: '',
        instruction: document(),
        material: document(field === 'material' ? text : ''),
        questions: [
          {
            questionId: 'q1',
            kind: 'SINGLE_CHOICE',
            prompt: document('Choose'),
            options: [
              { optionId: 'a', label: document('yes') },
              { optionId: 'b', label: document('no') },
            ],
            solution: { correctOptionId: 'a' },
            explanation: document(),
          },
        ],
      },
    ],
  };
}

describe('Learning test visible text limits', () => {
  const fields = [
    { field: 'title', limit: 200 },
    { field: 'description', limit: 2_000 },
    { field: 'material', limit: 30_000 },
  ] as const;

  it.each(fields)('should_accept_exact_limit_for_$field', ({ field, limit }) => {
    const input = payload(field, '👩‍💻'.repeat(limit));

    const parsed = parseLearningTestDraft(input);

    expect(parsed).toEqual(input);
    expect(() => validateLearningTestPublication(parsed)).not.toThrow();
  });

  it.each(fields)('should_reject_draft_above_limit_for_$field', ({ field, limit }) => {
    expect(() => parseLearningTestDraft(payload(field, 'a'.repeat(limit + 1)))).toThrow(
      BadRequestException,
    );
  });

  it.each(fields)('should_recheck_limits_at_publication_for_$field', ({ field, limit }) => {
    const parsed = parseLearningTestDraft(payload(field, 'valid'));
    const oversized =
      field === 'material'
        ? {
            ...parsed,
            groups: parsed.groups.map((group) => ({
              ...group,
              material: document('a'.repeat(limit + 1)),
            })),
          }
        : { ...parsed, [field]: 'a'.repeat(limit + 1) };

    expect(() => validateLearningTestPublication(oversized)).toThrow(BadRequestException);
  });

  it('should_count_original_spaces_when_a_title_would_be_short_after_trimming', () => {
    expect(() => parseLearningTestDraft(payload('title', `a${' '.repeat(200)}`))).toThrow(
      BadRequestException,
    );
  });

  it.each([
    { text: '', expected: 0 },
    { text: 'hello', expected: 5 },
    { text: 'e\u0301', expected: 1 },
    { text: '👩‍💻', expected: 1 },
    { text: 'a\nb', expected: 3 },
  ])('should_count_plain_text_graphemes_for_$text', ({ text, expected }) => {
    expect(countTextGraphemes(text)).toBe(expected);
  });
});
