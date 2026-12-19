import { render, screen } from '@testing-library/angular'
import { describe, expect, it } from 'vitest'
import type { GapDocument } from '../model'
import { RichText } from './rich-text'

function renderDocument(document: GapDocument, inline = false) {
  return render(RichText, { inputs: { document, inline } })
}

describe('RichText', () => {
  it('should render bold, italic and underline marks as strong, em and u', async () => {
    await renderDocument({
      schemaVersion: 1,
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Bold', marks: [{ type: 'bold' }] },
            { type: 'text', text: ' plain ' },
            {
              type: 'text',
              text: 'all',
              marks: [{ type: 'italic' }, { type: 'underline' }, { type: 'bold' }],
            },
          ],
        },
      ],
    })

    expect(screen.getByText('Bold').tagName).toBe('STRONG')
    const all = screen.getByText('all')
    expect(all.tagName).toBe('STRONG')
    expect(all.closest('u')?.closest('em')).not.toBeNull()
    expect(screen.getByRole('paragraph')).toHaveTextContent('Bold plain all')
  })

  it('should show markup inside content as text and never create elements from it', async () => {
    const { container } = await renderDocument({
      schemaVersion: 1,
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: '<img src=x onerror="alert(1)"><script>x()</script>' }],
        },
      ],
    })

    expect(screen.getByRole('paragraph')).toHaveTextContent(
      '<img src=x onerror="alert(1)"><script>x()</script>'
    )
    expect(container.querySelector('img, script')).toBeNull()
  })

  it('should number gaps in prompt order and render bullet and ordered lists', async () => {
    await renderDocument({
      schemaVersion: 1,
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'I ' },
            { type: 'gap', gapId: 'b' },
          ],
        },
        {
          type: 'orderedList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'gap', gapId: 'a' }] }],
            },
          ],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Point' }] }],
            },
          ],
        },
      ],
    })

    expect(screen.getByRole('paragraph')).toHaveTextContent('I [1]')
    const [ordered, bullet] = screen.getAllByRole('list')
    expect(ordered?.tagName).toBe('OL')
    expect(ordered).toHaveTextContent('[2]')
    expect(bullet?.tagName).toBe('UL')
    expect(bullet).toHaveTextContent('Point')
  })

  it('should separate paragraphs with a line break and no p elements when inline', async () => {
    const { container } = await renderDocument(
      {
        schemaVersion: 1,
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'One' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Two' }] },
        ],
      },
      true
    )

    expect(container.querySelector('p')).toBeNull()
    expect(container.querySelectorAll('br')).toHaveLength(1)
    expect(container).toHaveTextContent('OneTwo')
  })
})
