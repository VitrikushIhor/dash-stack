'use client'

import { ROUTES } from '@/shared/config'
import { useLearningOwnedTestLibrary } from '@/entities/learning'
import {
  LearningOwnedLibraryPage,
  type LearningOwnedLibraryResource,
} from './learning-owned-library-page'

type OwnedTest = NonNullable<
  ReturnType<typeof useLearningOwnedTestLibrary>['data']
>['items'][number]

const TEST_LIBRARY: LearningOwnedLibraryResource<OwnedTest> = {
  noun: 'test',
  title: 'My tests',
  description:
    'Manage your standalone tests. Topic exercises are listed with their topic.',
  signInDescription: 'Sign in to view and edit the tests you created.',
  emptyTitle: 'No tests yet',
  emptyDescription: 'Create a test to start building your library.',
  untitledLabel: 'Untitled test',
  editLabel: 'Edit test',
  create: { href: ROUTES.learningTestNew, label: 'Create a test' },
  browse: { href: ROUTES.learningTests, label: 'Browse tests' },
  itemId: (test) => test.testId,
  editHref: ROUTES.learningTestEdit,
  useLibrary: useLearningOwnedTestLibrary,
}

export function LearningOwnedTestLibraryPage() {
  return <LearningOwnedLibraryPage resource={TEST_LIBRARY} />
}
