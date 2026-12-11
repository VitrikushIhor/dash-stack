import { describe, expect, it } from 'vitest'
import {
  countTextAnswerGraphemes,
  hasAnswerValue,
  isPersistableTextAnswer,
  readAnswerValue,
} from './learning-text-answer'

describe('Learning TEXT answer values', () => {
  it('should_count_graphemes_including_emoji_and_combining_marks', () => {
    expect(countTextAnswerGraphemes('😀e\u0301')).toBe(2)
    expect(countTextAnswerGraphemes('😀'.repeat(500))).toBe(500)
    expect(countTextAnswerGraphemes('😀'.repeat(501))).toBe(501)
  })

  it('should_reject_postgres_unpersistable_unicode_but_accept_valid_surrogate_pairs', () => {
    expect(isPersistableTextAnswer('😀')).toBe(true)
    expect(isPersistableTextAnswer('\u0000')).toBe(false)
    expect(isPersistableTextAnswer('\ud800')).toBe(false)
    expect(isPersistableTextAnswer('\udfff')).toBe(false)
  })

  it('should_read_answers_only_from_own_properties', () => {
    const answers = Object.create({
      constructor: 'inherited answer',
    }) as Record<string, string>
    expect(hasAnswerValue(answers, 'constructor')).toBe(false)
    expect(readAnswerValue(answers, 'constructor')).toBe('')
    Object.defineProperty(answers, 'constructor', {
      value: 'own answer',
      enumerable: true,
      configurable: true,
    })
    expect(hasAnswerValue(answers, 'constructor')).toBe(true)
    expect(readAnswerValue(answers, 'constructor')).toBe('own answer')
  })
})
