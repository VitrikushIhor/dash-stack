import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LearningTopicMaterials } from './learning-topic-materials'

describe('LearningTopicMaterials', () => {
  it('should_render_formatted_text_lists_and_safe_external_links', () => {
    render(
      <LearningTopicMaterials
        content={[
          {
            type: 'heading',
            level: 1,
            content: [{ type: 'text', text: 'Predictions' }],
          },
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Use ' },
              {
                type: 'text',
                text: 'will',
                marks: [{ type: 'bold' }],
              },
              { type: 'text', text: ' for a prediction. ' },
              {
                type: 'text',
                text: 'More examples',
                marks: [{ type: 'link', href: 'https://example.com/grammar' }],
              },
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
            ],
          },
        ]}
      />
    )

    expect(screen.getByRole('heading', { name: 'Predictions' })).toBeVisible()
    expect(screen.getByText('will').tagName).toBe('STRONG')
    expect(screen.getByRole('link', { name: 'More examples' })).toHaveAttribute(
      'rel',
      'noopener noreferrer'
    )
    expect(screen.getByText('I think he will win.')).toBeVisible()
  })

  it('should_explain_when_a_topic_image_cannot_be_loaded', () => {
    render(
      <LearningTopicMaterials
        content={[
          { type: 'figure', assetId: 'private-asset-id', caption: 'A chart' },
        ]}
      />
    )

    expect(screen.getByRole('img', { name: 'A chart' })).toHaveTextContent(
      'Image preview is unavailable.'
    )
    expect(screen.getByText('A chart')).toBeVisible()
    expect(screen.queryByText('private-asset-id')).not.toBeInTheDocument()
  })
})
