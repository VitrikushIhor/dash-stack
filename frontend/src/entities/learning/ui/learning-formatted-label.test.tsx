import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { INLINE_MARK } from '../model/learning-question-constants'
import { LearningFormattedLabel } from './learning-formatted-label'

describe('LearningFormattedLabel', () => {
  it('should_render_each_inline_mark_as_its_semantic_tag', () => {
    const { container } = render(
      <LearningFormattedLabel
        label={{
          schemaVersion: 1,
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'plain ' },
                {
                  type: 'text',
                  text: 'styled',
                  marks: [
                    { type: INLINE_MARK.BOLD },
                    { type: INLINE_MARK.ITALIC },
                    { type: INLINE_MARK.UNDERLINE },
                  ],
                },
              ],
            },
          ],
        }}
      />
    )

    expect(container.innerHTML).toBe(
      'plain <u><em><strong>styled</strong></em></u>'
    )
  })
})
