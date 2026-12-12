import { extractDocumentText } from '../../../domain/documents/extract-document-text';
import type {
  GapLearningDocument,
  LearningDocument,
} from '../../../domain/documents/learning-document.types';

describe('extractDocumentText', () => {
  const cases: ReadonlyArray<{
    reason: string;
    paragraphs: readonly (readonly string[])[];
    expected: string;
  }> = [
    { reason: 'document_is_empty', paragraphs: [], expected: '' },
    { reason: 'paragraph_is_empty', paragraphs: [[]], expected: '' },
    { reason: 'adjacent_paragraphs_are_empty', paragraphs: [[], []], expected: '\n' },
    {
      reason: 'text_is_split_across_nodes',
      paragraphs: [['Hello ', 'world'], ['Next line']],
      expected: 'Hello world\nNext line',
    },
    {
      reason: 'text_contains_edge_and_internal_whitespace',
      paragraphs: [['  Hello ', ' world  '], [' Next ']],
      expected: '  Hello  world  \n Next ',
    },
    {
      reason: 'empty_paragraphs_surround_and_separate_text',
      paragraphs: [[], ['First'], [], ['Last'], []],
      expected: '\nFirst\n\nLast\n',
    },
    {
      reason: 'text_contains_unicode_and_newlines',
      paragraphs: [['Привіт ', '👩‍💻', ' e\u0301\nкінець']],
      expected: 'Привіт 👩‍💻 e\u0301\nкінець',
    },
  ];

  it.each(cases)('should_preserve_rendered_text_when_$reason', ({ paragraphs, expected }) => {
    const document: LearningDocument = {
      schemaVersion: 1,
      type: 'doc',
      content: paragraphs.map((texts) => ({
        type: 'paragraph',
        content: texts.map((text) => ({ type: 'text', text })),
      })),
    };

    const result = extractDocumentText(document);

    expect(result).toBe(expected);
  });

  it('should_extract_list_item_paragraphs_in_rendered_order_without_gap_metadata', () => {
    const document: GapLearningDocument = {
      schemaVersion: 1,
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Before' }] },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', text: 'We ' },
                    { type: 'gap', gapId: 'gap-1' },
                    { type: 'text', text: 'call.' },
                  ],
                },
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Then.' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Also.' }],
                },
              ],
            },
          ],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'After' }] },
      ],
    };

    expect(extractDocumentText(document)).toBe('Before\nWe call.\nThen.\nAlso.\nAfter');
  });
});
