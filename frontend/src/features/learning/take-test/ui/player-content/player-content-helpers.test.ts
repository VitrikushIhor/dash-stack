import { describe, expect, it } from 'vitest'
import { documentFromText } from '@/entities/learning'
import { hasOnlyShortOptions } from './player-content-helpers'

describe('hasOnlyShortOptions', () => {
  it('should_return_true_when_every_label_has_at_most_40_characters', () => {
    expect(
      hasOnlyShortOptions([
        { label: documentFromText('Paris') },
        { label: documentFromText('x'.repeat(40)) },
      ])
    ).toBe(true)
  })

  it('should_return_false_when_any_label_is_longer_than_40_characters', () => {
    expect(
      hasOnlyShortOptions([
        { label: documentFromText('Paris') },
        { label: documentFromText('x'.repeat(41)) },
      ])
    ).toBe(false)
  })
})
