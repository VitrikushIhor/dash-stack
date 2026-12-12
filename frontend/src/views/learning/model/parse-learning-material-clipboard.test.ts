import { describe, expect, it } from 'vitest'
import { parseLearningMaterialClipboard } from './parse-learning-material-clipboard'

describe('parseLearningMaterialClipboard', () => {
  it('should_preserve_supported_inline_formatting_and_absolute_web_links', () => {
    const result = parseLearningMaterialClipboard(
      '<p><strong>He</strong> <em>will</em> <a href="https://example.com/path">win</a></p>',
      'He will win'
    )

    expect(result).toEqual({
      nodes: [
        { type: 'text', text: 'He', marks: [{ type: 'bold' }] },
        { type: 'text', text: ' ' },
        { type: 'text', text: 'will', marks: [{ type: 'italic' }] },
        { type: 'text', text: ' ' },
        {
          type: 'text',
          text: 'win',
          marks: [{ type: 'link', href: 'https://example.com/path' }],
        },
      ],
      lostFormatting: false,
    })
  })

  it('should_flatten_block_structure_and_drop_unsafe_or_foreign_formatting', () => {
    const result = parseLearningMaterialClipboard(
      '<h2 style="color:red">Title</h2><p><a href="javascript:alert(1)">unsafe</a></p><script>ignore me</script>',
      'Title unsafe'
    )

    expect(result.nodes).toEqual([
      { type: 'text', text: 'Title' },
      { type: 'hardBreak' },
      { type: 'text', text: 'unsafe' },
    ])
    expect(result.lostFormatting).toBe(true)
    expect(JSON.stringify(result.nodes)).not.toContain('ignore me')
    expect(JSON.stringify(result.nodes)).not.toContain('javascript:')
  })

  it('should_preserve_plain_text_line_breaks_without_reporting_formatting_loss', () => {
    expect(parseLearningMaterialClipboard('', 'first\r\nsecond')).toEqual({
      nodes: [
        { type: 'text', text: 'first' },
        { type: 'hardBreak' },
        { type: 'text', text: 'second' },
      ],
      lostFormatting: false,
    })
  })

  it('should_preserve_leading_and_consecutive_plain_text_line_breaks', () => {
    expect(parseLearningMaterialClipboard('', '\nfirst\n\nthird\n')).toEqual({
      nodes: [
        { type: 'hardBreak' },
        { type: 'text', text: 'first' },
        { type: 'hardBreak' },
        { type: 'hardBreak' },
        { type: 'text', text: 'third' },
        { type: 'hardBreak' },
      ],
      lostFormatting: false,
    })
  })

  it('should_normalize_nested_marks_and_html_text_line_breaks', () => {
    expect(
      parseLearningMaterialClipboard(
        '<p><strong><b>bold</b></strong></p><p>first\nsecond</p>',
        'bold first second'
      )
    ).toEqual({
      nodes: [
        { type: 'text', text: 'bold', marks: [{ type: 'bold' }] },
        { type: 'hardBreak' },
        { type: 'text', text: 'first' },
        { type: 'hardBreak' },
        { type: 'text', text: 'second' },
      ],
      lostFormatting: false,
    })
  })
})
