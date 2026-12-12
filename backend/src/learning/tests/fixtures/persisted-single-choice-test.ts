export function document(text: string) {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  } as const;
}

export const persistedContent = {
  schemaVersion: 1,
  title: 'Stored test',
  description: 'Persistence mapper fixture',
  groups: [
    {
      groupKey: 'group-1',
      title: 'First group',
      instruction: document('Choose one'),
      material: document(''),
      questions: [
        {
          questionKey: 'question-1',
          kind: 'SINGLE_CHOICE',
          prompt: document('Which option?'),
          configuration: {
            options: [
              { optionId: 'option-a', label: document('A') },
              { optionId: 'option-b', label: document('B') },
            ],
          },
          solution: { correctOptionId: 'option-a' },
          explanation: document('A is correct'),
        },
      ],
    },
  ],
} as const;
