import { REVIEW_STATE_COPY, type ReviewStateCopy } from './test-review-copy.model'

/** Copy of the topic review (m06, m07, design README "Error codes and copy"). */
export const TOPIC_REVIEW_COPY = {
  eyebrow: 'Topic review · read only',
  topicIdLabel: 'Topic ID',
  exerciseIdLabel: 'Test ID',
  tabsLabel: 'Topic content',
  materials: 'Materials',
  exercises: (count: number) => `Exercises (${count})`,
  exerciseTitle: (number: number, title: string) =>
    title.trim().length === 0 ? `Exercise ${number}` : title,
  active: 'Active',
  permanentlyDeleteTopic: 'Permanently delete topic',
  noMaterials: 'There are no materials for this topic yet.',
  noExercises: 'This topic has no exercises.',
} as const

/** Full-card states of the topic review; only the topic-specific texts differ from the test. */
export const TOPIC_REVIEW_STATE_COPY = {
  ...REVIEW_STATE_COPY,
  private: {
    title: REVIEW_STATE_COPY.private.title,
    detail: 'This topic is private. Ask a platform administrator if it needs a review.',
  },
  invalidContent: {
    title: 'This topic can’t be shown',
    detail: REVIEW_STATE_COPY.invalidContent.detail,
  },
} as const satisfies Record<string, ReviewStateCopy>
