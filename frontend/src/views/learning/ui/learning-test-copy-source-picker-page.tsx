'use client'

import { type FormEvent, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/core/alert-dialog'
import { Button } from '@/shared/ui/core/button'
import { Label } from '@/shared/ui/core/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import { ErrorFallback } from '@/shared/ui/error-state'
import { WidgetErrorState } from '@/shared/ui/feedback'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import type { LearningTopicExerciseRemovalChoice } from '../api/generated/graphql'
import { useCopyLearningTestToTopic } from '../api/mutations/use-copy-learning-test-to-topic-mutation'
import { useRemoveLearningTopicExercise } from '../api/mutations/use-remove-learning-topic-exercise-mutation'
import { useLearningTestCopySources } from '../api/queries/use-learning-test-copy-sources'
import { useLearningTopicDraft } from '../api/queries/use-learning-topic-draft'
import {
  type LearningTestCopySourceEnglishLevel,
  type LearningTestCopySourceSnapshot,
  type LearningTestCopySourceSort,
  learningTestCopySourceEnglishLevels,
  learningTestCopySourceSnapshots,
  learningTestCopySourceSorts,
} from '../model/learning-test-copy-source-search-params'
import { useLearningTestCopySourceSearchParams } from '../model/use-learning-test-copy-source-search-params'
import { LearningSignInState } from './learning-sign-in-state'
import {
  CopySourceFilters,
  CopySourceResults,
  type LearningCopySource,
  SelectedCopySource,
  TopicExerciseList,
} from './learning-test-copy-source-picker-content'
import { LearningTopicCatalogSkeleton } from './skeletons/learning-topic-catalog-skeleton'
import { TopicAuthoringStartPage } from './topic-authoring-start-page'

const PAGE_SIZE = 20

function parseEnglishLevel(
  value: string
): LearningTestCopySourceEnglishLevel | undefined {
  return learningTestCopySourceEnglishLevels.find((level) => level === value)
}

function parseSort(value: string): LearningTestCopySourceSort | undefined {
  return learningTestCopySourceSorts.find((sort) => sort === value)
}

function parseSnapshot(
  value: string | null
): LearningTestCopySourceSnapshot | null {
  return (
    learningTestCopySourceSnapshots.find((snapshot) => snapshot === value) ??
    null
  )
}

function parseRevision(value: number | null): number | null {
  return value !== null && Number.isSafeInteger(value) && value >= 0
    ? value
    : null
}

export function LearningTestCopySourcePickerPage() {
  const params = useParams<{ topicId: string }>()
  return params.topicId ? (
    <AuthenticatedLearningTestCopySourcePicker topicId={params.topicId} />
  ) : (
    <TopicAuthoringStartPage />
  )
}

function AuthenticatedLearningTestCopySourcePicker({
  topicId,
}: {
  topicId: string
}) {
  const session = useCurrentUserState()
  if (session.authState.status === AUTH_STATE_STATUS.LOADING) {
    return <LearningTopicCatalogSkeleton label='tests to add' />
  }
  if (session.authState.status === AUTH_STATE_STATUS.ERROR) {
    return (
      <main className='mx-auto max-w-6xl px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Session unavailable'
          message={session.authState.message}
          reset={() => void session.refetch()}
        />
      </main>
    )
  }
  if (session.authState.status !== AUTH_STATE_STATUS.AUTHENTICATED) {
    return (
      <LearningSignInState
        title='Add exercises'
        description='Sign in to choose tests for your topic.'
      />
    )
  }

  return (
    <LearningTestCopySourcePickerSession
      key={session.authState.user.id}
      actorId={session.authState.user.id}
      topicId={topicId}
    />
  )
}

function LearningTestCopySourcePickerSession({
  actorId,
  topicId,
}: {
  actorId: string
  topicId: string
}) {
  const router = useRouter()
  const [filters, setFilters] = useLearningTestCopySourceSearchParams()
  const currentPage = Number.isSafeInteger(filters.page)
    ? Math.min(
        Math.max(1, filters.page),
        Math.floor(Number.MAX_SAFE_INTEGER / PAGE_SIZE) + 1
      )
    : 1
  const sourceFilters = {
    search: filters.search,
    englishLevel: filters.englishLevel,
    sort: filters.sort,
    page: currentPage,
  }
  const sources = useLearningTestCopySources(actorId, sourceFilters)
  const topic = useLearningTopicDraft(actorId, topicId)
  const copyMutation = useCopyLearningTestToTopic(actorId, topicId)
  const removeMutation = useRemoveLearningTopicExercise(actorId, topicId)
  const totalCount = sources.data?.totalCount ?? 0
  const pageSize = sources.data?.pageSize ?? PAGE_SIZE
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize))
  const selectedSnapshot = parseSnapshot(filters.sourceSnapshot)
  const selectedSource = sources.data?.items.find(
    (source) =>
      source.testId === filters.sourceTestId &&
      source.snapshot === selectedSnapshot
  )
  const selectedSourceRevision =
    selectedSource?.revision ?? parseRevision(filters.sourceRevision)
  const [isSearchPending, setIsSearchPending] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [isRemovalRecoveryPending, setIsRemovalRecoveryPending] =
    useState(false)
  const [isTopicReloadPending, setIsTopicReloadPending] = useState(false)
  const [pendingRemoval, setPendingRemoval] = useState<{
    exercise: NonNullable<typeof topic.data>['exercises'][number]
    choice: LearningTopicExerciseRemovalChoice
    expectedRevision: number
    operationId: string
  } | null>(null)

  if (topic.isPending) {
    return <LearningTopicCatalogSkeleton label='topic draft' />
  }
  if (topic.isError || topic.data === undefined) {
    return (
      <main className='mx-auto max-w-6xl px-4 py-8 sm:px-6'>
        <WidgetErrorState
          title='Could not load topic draft'
          description={topic.error?.message ?? 'Could not load topic draft.'}
          onRetry={() => void topic.refetch()}
        />
      </main>
    )
  }
  const topicData = topic.data

  async function copySource(source: {
    testId: string
    snapshot: LearningTestCopySourceSnapshot
    revision: number
  }) {
    setCopyError(null)
    try {
      const copied = await copyMutation.mutateAsync({
        topicId,
        sourceTestId: source.testId,
        sourceSnapshot: source.snapshot,
        expectedSourceRevision: source.revision,
        expectedTopicRevision: topicData.revision,
        operationId: globalThis.crypto.randomUUID(),
      })
      void setFilters({
        sourceTestId: null,
        sourceSnapshot: null,
        sourceRevision: null,
      })
      await topic.refetch()
      router.replace(
        `/learning/topics/${encodeURIComponent(copied.topicId)}/edit/exercises`
      )
    } catch (error: unknown) {
      setCopyError(getCopyErrorMessage(error))
      await Promise.allSettled([sources.refetch(), topic.refetch()])
    }
  }

  async function confirmRemoval() {
    if (!pendingRemoval) return
    setRemoveError(null)
    try {
      await removeMutation.mutateAsync({
        topicId,
        testId: pendingRemoval.exercise.testId,
        expectedRevision: pendingRemoval.expectedRevision,
        choice: pendingRemoval.choice,
        operationId: pendingRemoval.operationId,
      })
      setPendingRemoval(null)
    } catch (error: unknown) {
      const operationError =
        error instanceof Error
          ? error.message
          : 'The exercise could not be removed.'
      setIsRemovalRecoveryPending(true)
      let refreshError: string | null = null
      try {
        const refreshResult = await topic.refetch()
        if (refreshResult.isError) refreshError = refreshResult.error.message
      } catch (error_: unknown) {
        refreshError =
          error_ instanceof Error
            ? error_.message
            : 'The topic could not be reloaded.'
      }
      setPendingRemoval(null)
      setIsRemovalRecoveryPending(false)
      setRemoveError(
        refreshError !== null
          ? `${operationError} The topic could not be reloaded: ${refreshError}. Reload it before trying again.`
          : `${operationError} The topic was reloaded. Reopen the confirmation to retry with the latest revision.`
      )
    }
  }

  async function reloadTopicAfterRemovalError() {
    setIsTopicReloadPending(true)
    try {
      const refreshResult = await topic.refetch()
      if (refreshResult.isError) {
        setRemoveError(
          `The topic could not be reloaded: ${refreshResult.error.message}`
        )
        return
      }
      setRemoveError(null)
    } catch (error: unknown) {
      setRemoveError(
        error instanceof Error
          ? `The topic could not be reloaded: ${error.message}`
          : 'The topic could not be reloaded.'
      )
    } finally {
      setIsTopicReloadPending(false)
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const search = new FormData(event.currentTarget).get('search')
    if (typeof search !== 'string') return
    setIsSearchPending(true)
    void setFilters({ search, page: 1 }).finally(() =>
      setIsSearchPending(false)
    )
  }

  function changeEnglishLevel(value: string) {
    const englishLevel = value === 'ALL' ? null : parseEnglishLevel(value)
    if (value !== 'ALL' && englishLevel === undefined) return
    void setFilters({ englishLevel, page: 1 })
  }

  function changeSort(value: string) {
    const sort = parseSort(value)
    if (sort === undefined) return
    void setFilters({ sort, page: 1 })
  }

  function clearFilters() {
    void setFilters({
      search: '',
      englishLevel: null,
      sort: 'NEWEST',
      page: 1,
    })
  }

  function clearSelection() {
    void setFilters({
      sourceTestId: null,
      sourceSnapshot: null,
      sourceRevision: null,
    })
  }

  function selectSource(source: LearningCopySource) {
    void setFilters({
      sourceTestId: source.testId,
      sourceSnapshot: source.snapshot,
      sourceRevision: source.revision,
    })
  }

  const topicTitle = getTopicTitle(topicData.content)

  return (
    <main className='mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-6'>
      <header className='space-y-2'>
        <p className='text-muted-foreground text-sm'>Learning</p>
        <h1 className='text-3xl font-semibold'>
          Add exercises to {topicTitle}
        </h1>
        <p className='text-muted-foreground max-w-2xl'>
          Choose one of your test drafts or a published test that you own or can
          access publicly.
        </p>
        <Button asChild variant='outline' className='mt-2'>
          <Link href={`/learning/topics/${encodeURIComponent(topicId)}/edit`}>
            Back to topic
          </Link>
        </Button>
      </header>

      {filters.sourceTestId && selectedSnapshot && (
        <SelectedCopySource
          testId={filters.sourceTestId}
          snapshot={selectedSnapshot}
          source={selectedSource}
          revision={selectedSourceRevision ?? null}
          isCopyPending={copyMutation.isPending}
          onClear={clearSelection}
          onAdd={(source) => void copySource(source)}
        />
      )}

      <CopySourceFilters
        filters={filters}
        isSearchPending={isSearchPending}
        onSearchSubmit={submitSearch}
        onEnglishLevelChange={changeEnglishLevel}
        onSortChange={changeSort}
      />

      <TopicExerciseList
        exercises={topicData.exercises}
        isRemovalPending={removeMutation.isPending || isRemovalRecoveryPending}
        onRemove={(exercise) => {
          setRemoveError(null)
          setPendingRemoval({
            exercise,
            choice: 'KEEP_PRIVATE',
            expectedRevision: topicData.revision,
            operationId: globalThis.crypto.randomUUID(),
          })
        }}
      />

      <AlertDialog
        open={pendingRemoval !== null}
        onOpenChange={(open) => {
          if (!open && !removeMutation.isPending && !isRemovalRecoveryPending) {
            setPendingRemoval(null)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove exercise from this topic?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingRemoval?.exercise.publishedPosition !== null &&
              pendingRemoval?.exercise.publishedPosition !== undefined
                ? 'This exercise is in a published version; it will only be removed from the draft.'
                : 'Choose what happens to this exercise.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {pendingRemoval?.exercise.publishedPosition === null && (
            <RadioGroup
              value={pendingRemoval.choice}
              disabled={removeMutation.isPending || isRemovalRecoveryPending}
              onValueChange={(value) => {
                if (value !== 'DELETE' && value !== 'KEEP_PRIVATE') return
                setPendingRemoval((current) =>
                  current ? { ...current, choice: value } : current
                )
              }}
            >
              <div className='flex items-start gap-2'>
                <RadioGroupItem
                  value='KEEP_PRIVATE'
                  id='keep-exercise-private'
                />
                <Label htmlFor='keep-exercise-private'>
                  <span className='block'>Keep private</span>
                  <span className='text-muted-foreground block font-normal'>
                    Remove it from this topic and keep it in your test library.
                  </span>
                </Label>
              </div>
              <div className='flex items-start gap-2'>
                <RadioGroupItem value='DELETE' id='delete-exercise' />
                <Label htmlFor='delete-exercise'>
                  <span className='block'>Delete test</span>
                  <span className='text-muted-foreground block font-normal'>
                    Remove it from this topic and your test library.
                  </span>
                </Label>
              </div>
            </RadioGroup>
          )}
          <AlertDialogFooter>
            <Button
              variant='outline'
              disabled={removeMutation.isPending || isRemovalRecoveryPending}
              onClick={() => setPendingRemoval(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={removeMutation.isPending || isRemovalRecoveryPending}
              onClick={() => void confirmRemoval()}
            >
              {getRemovalActionLabel(
                removeMutation.isPending,
                isRemovalRecoveryPending
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {removeError && pendingRemoval === null && (
        <div role='alert' className='text-destructive text-sm'>
          <p>{removeError}</p>
          <Button
            variant='outline'
            disabled={isTopicReloadPending}
            onClick={() => void reloadTopicAfterRemovalError()}
          >
            {isTopicReloadPending ? 'Reloading topic…' : 'Reload topic'}
          </Button>
        </div>
      )}

      {copyError && (
        <CopyMutationError
          message={copyError}
          onRetry={() => {
            setCopyError(null)
            void Promise.allSettled([sources.refetch(), topic.refetch()])
          }}
        />
      )}

      <CopySourceResults
        sources={sources}
        selectedTestId={filters.sourceTestId}
        selectedSnapshot={selectedSnapshot}
        exercises={topicData.exercises}
        isCopyPending={copyMutation.isPending}
        currentPage={currentPage}
        pageCount={pageCount}
        onSelect={selectSource}
        onPageChange={(page) => void setFilters({ page })}
        onResetFilters={clearFilters}
        onGoToLastPage={(page) => void setFilters({ page })}
      />
    </main>
  )
}

function CopyMutationError({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <div role='alert' className='text-destructive text-sm'>
      <p>{message}</p>
      <Button variant='outline' onClick={onRetry}>
        Reload and try again
      </Button>
    </div>
  )
}

function getCopyErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'The selected test could not be added. Reload and try again.'
}

function getRemovalActionLabel(
  isRemovalPending: boolean,
  isRecoveryPending: boolean
): string {
  if (isRemovalPending) return 'Removing…'
  if (isRecoveryPending) return 'Reloading topic…'
  return 'Confirm removal'
}

function getTopicTitle(content: unknown): string {
  if (
    typeof content === 'object' &&
    content !== null &&
    'title' in content &&
    typeof content.title === 'string'
  ) {
    return content.title
  }
  return 'Untitled topic'
}
