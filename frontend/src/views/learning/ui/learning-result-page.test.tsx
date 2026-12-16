import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type LearningResult } from '@/entities/learning'
import { AUTH_STATE_STATUS } from '@/entities/user'
import { useLearningResult } from '@/features/learning/view-result'
import { LearningResultPage } from './learning-result-page'

vi.mock('@/features/learning/view-result', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/learning/view-result')>()),
  useLearningResult: vi.fn(),
}))

const result: LearningResult = {
  attemptId: 'attempt-1',
  resultCapability: null,
  submittedAt: '2026-12-06T12:00:00.000Z',
  expiresAt: '2026-12-09T12:00:00.000Z',
  content: {
    schemaVersion: 1,
    title: 'Exercise 1',
    description: '',
    groups: [],
  },
  score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
  questions: [],
}

describe('LearningResultPage', () => {
  beforeEach(() => {
    vi.mocked(useLearningResult).mockReturnValue({
      authState: {
        status: AUTH_STATE_STATUS.AUTHENTICATED,
        user: { id: 'user-1', firstName: 'Ihor', email: 'ihor@example.com' },
      },
      result,
      isLoading: false,
      isUnavailable: false,
      expired: false,
      error: null,
      retry: vi.fn(),
      retrySession: vi.fn(),
    })
  })

  it('should_return_to_the_topic_exercise_after_viewing_its_result', () => {
    render(
      <LearningResultPage
        attemptId='attempt-1'
        testId='test-1'
        topicId='topic-1'
      />
    )

    expect(
      screen.getByRole('link', { name: 'Take the test again' })
    ).toHaveAttribute('href', '/learning/topics/topic-1/exercises/test-1')
    expect(screen.getByRole('link', { name: 'Back to topic' })).toHaveAttribute(
      'href',
      '/learning/topics/topic-1'
    )
  })

  it('should_label_the_result_as_a_learning_test', () => {
    render(<LearningResultPage attemptId='attempt-1' testId='test-1' />)

    expect(screen.getByText('Learning test')).toBeVisible()
  })
})
