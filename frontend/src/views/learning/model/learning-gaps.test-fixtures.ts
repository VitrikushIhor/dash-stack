import { createEmptyGapsQuestion, documentFromText } from './learning-content'

export function createTextGapQuestion(): ReturnType<
  typeof createEmptyGapsQuestion
> {
  const question = createEmptyGapsQuestion()
  return {
    ...question,
    prompt: {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        {
          type: 'paragraph' as const,
          content: [
            { type: 'text' as const, text: 'I ' },
            { type: 'gap' as const, gapId: 'gap-1' },
            { type: 'text' as const, text: ' call.' },
          ],
        },
      ],
    },
    configuration: { gaps: [{ gapId: 'gap-1', mode: 'TEXT' as const }] },
    solution: {
      gaps: [
        { gapId: 'gap-1', mode: 'TEXT' as const, acceptedAnswers: ['will'] },
      ],
    },
  }
}

export function createSelectGapQuestion(): ReturnType<
  typeof createEmptyGapsQuestion
> {
  const question = createEmptyGapsQuestion()
  return {
    ...question,
    prompt: {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        {
          type: 'paragraph' as const,
          content: [{ type: 'gap' as const, gapId: 'gap-1' }],
        },
      ],
    },
    configuration: {
      gaps: [
        {
          gapId: 'gap-1',
          mode: 'SELECT' as const,
          options: [
            { optionId: 'option-1', label: documentFromText('will') },
            { optionId: 'option-2', label: documentFromText('would') },
          ],
        },
      ],
    },
    solution: {
      gaps: [
        {
          gapId: 'gap-1',
          mode: 'SELECT' as const,
          correctOptionId: 'option-2',
        },
      ],
    },
  }
}
