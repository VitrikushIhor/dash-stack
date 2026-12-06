import { describe, expect, it } from 'vitest'
import { buildLearningTestResultHref } from './learning-result-route'

describe('buildLearningTestResultHref', () => {
  it('should_preserve_the_topic_context_for_an_embedded_test_result', () => {
    expect(buildLearningTestResultHref('attempt 1', 'test 1', 'topic 1')).toBe(
      '/learning/results/attempt%201?testId=test+1&topicId=topic+1'
    )
  })

  it('should_keep_standalone_result_urls_unchanged', () => {
    expect(buildLearningTestResultHref('attempt-1', 'test-1')).toBe(
      '/learning/results/attempt-1?testId=test-1'
    )
  })
})
