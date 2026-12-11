import {
  countLearningMaterialGraphemes,
  extractLearningMaterialText,
  parseLearningMaterialDocument,
} from '../../../application/validation/learning-material-document.schema';
import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';

const textParagraph = (text: string) => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
});

const paragraphDocument = (content: readonly unknown[]) => ({
  schemaVersion: 1,
  type: 'doc',
  content: [{ type: 'paragraph', content }],
});

describe('Learning material document schema', () => {
  it('should_parse_the_agreed_material_nodes_and_render_text_in_document_order', () => {
    const document = {
      schemaVersion: 1,
      type: 'doc',
      content: [
        {
          type: 'heading',
          level: 2,
          content: [{ type: 'text', text: 'Predictions', marks: [{ type: 'bold' }] }],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'We use ' },
            {
              type: 'text',
              text: 'will',
              marks: [{ type: 'italic' }, { type: 'link', href: 'https://example.test/will' }],
            },
            { type: 'hardBreak' },
            { type: 'text', text: 'for a prediction.' },
          ],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'I think he will win.' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'She will be a doctor.' }],
                },
              ],
            },
          ],
        },
        {
          type: 'blockquote',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Future facts' }] }],
        },
        {
          type: 'orderedList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First step' }] }],
            },
          ],
        },
      ],
    };

    const parsed = parseLearningMaterialDocument(document);

    expect(parsed).toEqual(document);
    expect(extractLearningMaterialText(parsed)).toBe(
      'Predictions\nWe use will\nfor a prediction.\nI think he will win.\nShe will be a doctor.\nFuture facts\nFirst step',
    );
  });

  it('should_render_figure_captions_as_visible_text_without_counting_asset_ids', () => {
    const document = parseLearningMaterialDocument({
      schemaVersion: 1,
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Rule' }] },
        { type: 'figure', assetId: 'asset-1', caption: 'Example image' },
        { type: 'paragraph', content: [{ type: 'text', text: 'Next rule' }] },
      ],
    });

    expect(extractLearningMaterialText(document)).toBe('Rule\nExample image\nNext rule');
    expect(countLearningMaterialGraphemes(document)).toBe('Rule\nExample image\nNext rule'.length);
  });

  it('should_reject_more_than_50_topic_material_image_insertions', () => {
    const figures = Array.from({ length: 51 }, (_, index) => ({
      type: 'figure',
      assetId: `asset-${index}`,
      caption: '',
    }));

    expect(() =>
      parseLearningMaterialDocument({ schemaVersion: 1, type: 'doc', content: figures }),
    ).toThrow('Learning topic materials exceed the image insertion limit');
  });

  it('should_reject_a_figure_with_an_invalid_or_unbounded_caption', () => {
    expect(() =>
      parseLearningMaterialDocument({
        schemaVersion: 1,
        type: 'doc',
        content: [{ type: 'figure', assetId: '', caption: '' }],
      }),
    ).toThrow();
    expect(() =>
      parseLearningMaterialDocument({
        schemaVersion: 1,
        type: 'doc',
        content: [{ type: 'figure', assetId: 'asset-1', caption: 'x'.repeat(2_001) }],
      }),
    ).toThrow();
  });

  it('should_count_caption_limits_as_extended_grapheme_clusters', () => {
    expect(() =>
      parseLearningMaterialDocument({
        schemaVersion: 1,
        type: 'doc',
        content: [{ type: 'figure', assetId: 'asset-1', caption: '😀'.repeat(2_000) }],
      }),
    ).not.toThrow();
    expect(() =>
      parseLearningMaterialDocument({
        schemaVersion: 1,
        type: 'doc',
        content: [{ type: 'figure', assetId: 'asset-1', caption: '😀'.repeat(2_001) }],
      }),
    ).toThrow();
  });

  it.each([
    ['unknown_root_field', { extra: true }],
    ['unknown_block_type', { content: [{ type: 'html', value: '<b>text</b>' }] }],
    [
      'unknown_text_attribute',
      { content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A', style: 'x' }] }] },
    ],
    [
      'unknown_mark',
      {
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'A', marks: [{ type: 'highlight' }] }],
          },
        ],
      },
    ],
    [
      'unsafe_link_protocol',
      {
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'A', marks: [{ type: 'link', href: 'javascript:alert(1)' }] },
            ],
          },
        ],
      },
    ],
    [
      'raw_line_break_in_text',
      { content: [{ type: 'paragraph', content: [{ type: 'text', text: 'first\nsecond' }] }] },
    ],
    ['invalid_heading_level', { content: [{ type: 'heading', level: 4, content: [] }] }],
  ])('should_reject_%s', (_reason, override) => {
    const document = {
      schemaVersion: 1,
      type: 'doc',
      content: [{ type: 'paragraph', content: [] }],
      ...override,
    };

    expect(() => parseLearningMaterialDocument(document)).toThrow();
  });

  it('should_reject_a_list_nested_beyond_the_agreed_depth', () => {
    const nestedList = (depth: number): unknown => ({
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content:
            depth === 1
              ? [{ type: 'paragraph', content: [{ type: 'text', text: 'item' }] }]
              : [nestedList(depth - 1)],
        },
      ],
    });

    expect(() =>
      parseLearningMaterialDocument({
        schemaVersion: 1,
        type: 'doc',
        content: [nestedList(4)],
      }),
    ).toThrow();
  });

  it('should_reject_documents_beyond_the_node_budget', () => {
    const content = Array.from({ length: 5_000 }, () => ({
      type: 'paragraph',
      content: [{ type: 'text', text: 'x' }],
    }));

    expect(() => parseLearningMaterialDocument({ schemaVersion: 1, type: 'doc', content })).toThrow(
      LEARNING_ERRORS.DOCUMENT_NODE_LIMIT_EXCEEDED,
    );
  });

  it('should_reject_document_nesting_beyond_the_depth_budget', () => {
    let nested: unknown = 'deep';
    for (let depth = 0; depth < 14; depth += 1) nested = { child: nested };

    expect(() =>
      parseLearningMaterialDocument({
        schemaVersion: 1,
        type: 'doc',
        content: [],
        unexpected: nested,
      }),
    ).toThrow(LEARNING_ERRORS.DOCUMENT_DEPTH_LIMIT_EXCEEDED);
  });

  it('should_reject_a_document_beyond_the_serialized_byte_budget', () => {
    expect(() =>
      parseLearningMaterialDocument({
        schemaVersion: 1,
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x'.repeat(1_048_576) }] }],
      }),
    ).toThrow(LEARNING_ERRORS.DOCUMENT_SIZE_LIMIT_EXCEEDED);
  });

  it('should_reject_cyclic_input_without_recursing_forever', () => {
    const content: unknown[] = [];
    content.push(content);

    expect(() => parseLearningMaterialDocument({ schemaVersion: 1, type: 'doc', content })).toThrow(
      LEARNING_ERRORS.INVALID_PARSE_DOCUMENT,
    );
  });

  it('should_reject_wide_arrays_and_objects_with_a_client_error', () => {
    const wideLength = 200_000;
    const wideObject = Object.fromEntries(
      Array.from({ length: wideLength }, (_, index) => [`key${index}`, 0]),
    );

    expect(() =>
      parseLearningMaterialDocument({
        schemaVersion: 1,
        type: 'doc',
        content: new Array(wideLength).fill(0),
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      parseLearningMaterialDocument({ schemaVersion: 1, type: 'doc', content: [], wideObject }),
    ).toThrow(BadRequestException);
  });

  it.each(['https://example.test/\u0000', 'https://example.test/\ud800'])(
    'should_reject_link_hrefs_that_cannot_be_persisted: %j',
    (href) => {
      expect(() =>
        parseLearningMaterialDocument(
          paragraphDocument([{ type: 'text', text: 'link', marks: [{ type: 'link', href }] }]),
        ),
      ).toThrow(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);
    },
  );

  it.each([
    ['an empty list', { type: 'bulletList', content: [] }],
    ['an empty list item', { type: 'bulletList', content: [{ type: 'listItem', content: [] }] }],
    [
      'a list item that starts with a list',
      {
        type: 'orderedList',
        content: [
          {
            type: 'listItem',
            content: [
              {
                type: 'bulletList',
                content: [{ type: 'listItem', content: [textParagraph('nested')] }],
              },
            ],
          },
        ],
      },
    ],
  ])('should_reject_%s', (_, list) => {
    expect(() =>
      parseLearningMaterialDocument({ schemaVersion: 1, type: 'doc', content: [list] }),
    ).toThrow(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);
  });
});
