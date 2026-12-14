'use client'

import { ROUTES } from '@/shared/config'
import { useLearningOwnedTopicLibrary } from '@/entities/learning'
import {
  LearningOwnedLibraryPage,
  type LearningOwnedLibraryResource,
} from './learning-owned-library-page'

type OwnedTopic = NonNullable<
  ReturnType<typeof useLearningOwnedTopicLibrary>['data']
>['items'][number]

const TOPIC_LIBRARY: LearningOwnedLibraryResource<OwnedTopic> = {
  noun: 'topic',
  title: 'My topics',
  description: 'Manage the topics you created, their materials and exercises.',
  signInDescription: 'Sign in to view and edit the topics you created.',
  emptyTitle: 'No topics yet',
  emptyDescription: 'Create a topic to start building your library.',
  untitledLabel: 'Untitled topic',
  editLabel: 'Edit topic',
  create: { href: ROUTES.learningTopicNew, label: 'Create a topic' },
  browse: { href: ROUTES.learningTopics, label: 'Browse topics' },
  itemId: (topic) => topic.topicId,
  editHref: ROUTES.learningTopicEdit,
  useLibrary: useLearningOwnedTopicLibrary,
}

export function LearningOwnedTopicLibraryPage() {
  return <LearningOwnedLibraryPage resource={TOPIC_LIBRARY} />
}
