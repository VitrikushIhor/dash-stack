import { describe, expect, it } from 'vitest'
import {
  buildLearningTestHref,
  buildLearningTestResultHref,
} from './learning-result-route'

describe('buildLearningTestHref', () => {
  it('should_open_an_embedded_test_from_its_topic', () => {
    expect(buildLearningTestHref('test 1', 'topic 1')).toBe(
      '/learning/topics/topic%201/exercises/test%201'
    )
  })

  it('should_open_a_standalone_test_without_topic_context', () => {
    expect(buildLearningTestHref('test 1')).toBe('/learning/tests/test%201')
  })
})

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
