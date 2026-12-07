import { describe, expect, it } from 'vitest'
import {
  canCountTextAnswerGraphemes,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
  normalizeTextAnswer,
} from './learning-text-answer'

describe('Learning TEXT answer values', () => {
  it('should_count_graphemes_including_emoji_and_combining_marks', () => {
    expect(countTextAnswerGraphemes('😀e\u0301')).toBe(2)
    expect(countTextAnswerGraphemes('😀'.repeat(500))).toBe(500)
    expect(countTextAnswerGraphemes('😀'.repeat(501))).toBe(501)
  })

  it('should_reject_unpersistable_unicode_and_accept_valid_surrogate_pairs', () => {
    expect(isPersistableTextAnswer('😀')).toBe(true)
    expect(isPersistableTextAnswer('\u0000')).toBe(false)
    expect(isPersistableTextAnswer('\ud800')).toBe(false)
    expect(isPersistableTextAnswer('\udfff')).toBe(false)
  })

  it('should_normalize_answers_like_the_backend', () => {
    expect(normalizeTextAnswer('  Cafe\u0301  ')).toBe('café')
  })

  it('should_require_grapheme_support_instead_of_approximating_the_limit', () => {
    if (canCountTextAnswerGraphemes()) {
      expect(countTextAnswerGraphemes('e\u0301'.repeat(500))).toBe(500)
      return
    }
    expect(() => countTextAnswerGraphemes('e\u0301'.repeat(500))).toThrow(
      'Grapheme counting is unavailable in this environment'
    )
  })
})
