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
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/shared/ui/core/card'
import { Input } from '@/shared/ui/core/input'
import { Label } from '@/shared/ui/core/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import { ErrorFallback } from '@/shared/ui/error-state'
import { EmptyState, WidgetErrorState } from '@/shared/ui/feedback'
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
  if (session.authState.status === AUTH_STATE_STATUS.LOADING)
    return <LearningTopicCatalogSkeleton label='tests to add' />
  if (session.authState.status === AUTH_STATE_STATUS.ERROR)
    return (
      <main className='mx-auto max-w-6xl px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Session unavailable'
          message={session.authState.message}
          reset={() => void session.refetch()}
        />
      </main>
    )
  if (session.authState.status !== AUTH_STATE_STATUS.AUTHENTICATED)
    return (
      <LearningSignInState
        title='Add exercises'
        description='Sign in to choose tests for your topic.'
      />
    )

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

  async function copySource(source: {
    testId: string
    snapshot: LearningTestCopySourceSnapshot
    revision: number
  }) {
    if (!topic.data) return
    setCopyError(null)
    try {
      const copied = await copyMutation.mutateAsync({
        topicId,
        sourceTestId: source.testId,
        sourceSnapshot: source.snapshot,
        expectedSourceRevision: source.revision,
        expectedTopicRevision: topic.data.revision,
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
      setCopyError(
        error instanceof Error
          ? error.message
          : 'The selected test could not be added. Reload and try again.'
      )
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
      } catch (refreshFailure: unknown) {
        refreshError =
          refreshFailure instanceof Error
            ? refreshFailure.message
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

  if (topic.isPending)
    return <LearningTopicCatalogSkeleton label='topic draft' />
  if (topic.isError)
    return (
      <main className='mx-auto max-w-6xl px-4 py-8 sm:px-6'>
        <WidgetErrorState
          title='Could not load topic draft'
          description={topic.error.message}
          onRetry={() => void topic.refetch()}
        />
      </main>
    )

  const topicContent =
    typeof topic.data.content === 'object' && topic.data.content !== null
      ? topic.data.content
      : null
  const topicTitle =
    topicContent &&
    'title' in topicContent &&
    typeof topicContent.title === 'string'
      ? topicContent.title
      : 'Untitled topic'

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const search = new FormData(event.currentTarget).get('search')
    if (typeof search !== 'string') return
    setIsSearchPending(true)
    void setFilters({ search, page: 1 }).finally(() =>
      setIsSearchPending(false)
    )
  }

  function selectSnapshot(
    source: { testId: string; revision: number },
    snapshot: LearningTestCopySourceSnapshot
  ) {
    void setFilters({
      sourceTestId: source.testId,
      sourceSnapshot: snapshot,
      sourceRevision: source.revision,
    })
  }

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
        <section
          aria-label='Selected test source'
          className='bg-muted/50 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between'
        >
          <div>
            <p className='text-sm font-medium'>Selected source</p>
            {selectedSource ? (
              <>
                <p>{selectedSource.title || 'Untitled test'}</p>
                <p className='text-muted-foreground text-sm'>
                  {selectedSource.snapshot === 'DRAFT'
                    ? 'Your draft'
                    : selectedSource.isOwnedByActor
                      ? 'Your published version'
                      : 'Public test'}
                  {' · revision '}
                  {selectedSource.revision}
                </p>
              </>
            ) : (
              <p className='text-muted-foreground text-sm'>
                Selected source {filters.sourceTestId} ({selectedSnapshot});
                metadata is outside the current results page. Revision{' '}
                {selectedSourceRevision ?? 'unavailable'}.
              </p>
            )}
          </div>
          <Button
            variant='outline'
            onClick={() =>
              void setFilters({
                sourceTestId: null,
                sourceSnapshot: null,
                sourceRevision: null,
              })
            }
          >
            Clear selection
          </Button>
          {selectedSourceRevision !== null &&
            selectedSourceRevision !== undefined && (
              <Button
                disabled={copyMutation.isPending}
                onClick={() =>
                  void copySource({
                    testId: filters.sourceTestId!,
                    snapshot: selectedSnapshot,
                    revision: selectedSourceRevision,
                  })
                }
              >
                {copyMutation.isPending ? 'Adding…' : 'Add selected source'}
              </Button>
            )}
        </section>
      )}

      <section aria-label='Test copy source filters' className='space-y-4'>
        <form
          key={filters.search}
          className='flex flex-col gap-2 sm:flex-row'
          onSubmit={submitSearch}
        >
          <Input
            name='search'
            type='search'
            aria-label='Search tests'
            defaultValue={filters.search}
            placeholder='Search test titles and descriptions'
            className='sm:max-w-xl'
          />
          <Button type='submit' disabled={isSearchPending}>
            Search
          </Button>
        </form>

        <div className='grid gap-4 sm:grid-cols-2'>
          <div className='space-y-2'>
            <Label htmlFor='learning-copy-source-level'>English level</Label>
            <Select
              value={filters.englishLevel ?? 'ALL'}
              onValueChange={(value) => {
                const englishLevel =
                  value === 'ALL' ? null : parseEnglishLevel(value)
                if (value !== 'ALL' && englishLevel === undefined) return
                void setFilters({ englishLevel, page: 1 })
              }}
            >
              <SelectTrigger
                id='learning-copy-source-level'
                aria-label='English level'
                className='w-full'
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='ALL'>All levels</SelectItem>
                <SelectItem value='NONE'>No level</SelectItem>
                {learningTestCopySourceEnglishLevels
                  .filter((level) => level !== 'NONE')
                  .map((level) => (
                    <SelectItem key={level} value={level}>
                      {level}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className='space-y-2'>
            <Label htmlFor='learning-copy-source-sort'>Sort tests</Label>
            <Select
              value={filters.sort}
              onValueChange={(value) => {
                const sort = parseSort(value)
                if (sort === undefined) return
                void setFilters({ sort, page: 1 })
              }}
            >
              <SelectTrigger
                id='learning-copy-source-sort'
                aria-label='Sort tests'
                className='w-full'
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='NEWEST'>Newest</SelectItem>
                <SelectItem value='MOST_VIEWED'>Most viewed</SelectItem>
                <SelectItem value='TITLE'>Title</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      <section aria-label='Current topic exercises' className='space-y-2'>
        <h2 className='text-lg font-semibold'>Exercises in this topic</h2>
        {topic.data.exercises.length === 0 ? (
          <p className='text-muted-foreground text-sm'>
            No exercises have been added yet.
          </p>
        ) : (
          <ol className='space-y-2'>
            {topic.data.exercises.map((exercise) => (
              <li
                key={exercise.testId}
                className='flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between'
              >
                <span>
                  {exercise.title?.trim() || 'Untitled exercise'}
                  {exercise.publishedPosition !== null && (
                    <span className='text-muted-foreground ml-2 text-sm'>
                      Published
                    </span>
                  )}
                  {exercise.draftPosition === null &&
                    exercise.publishedPosition !== null && (
                      <span className='text-muted-foreground ml-2 text-sm'>
                        Not in the current draft
                      </span>
                    )}
                </span>
                {exercise.draftPosition !== null && (
                  <Button
                    type='button'
                    variant='outline'
                    disabled={
                      removeMutation.isPending || isRemovalRecoveryPending
                    }
                    onClick={() => {
                      setRemoveError(null)
                      setPendingRemoval({
                        exercise,
                        choice: 'KEEP_PRIVATE',
                        expectedRevision: topic.data.revision,
                        operationId: globalThis.crypto.randomUUID(),
                      })
                    }}
                  >
                    Remove exercise
                  </Button>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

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
              disabled={isRemovalRecoveryPending}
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
                  Keep private
                  <span className='text-muted-foreground block font-normal'>
                    Remove it from this topic and keep it in your test library.
                  </span>
                </Label>
              </div>
              <div className='flex items-start gap-2'>
                <RadioGroupItem value='DELETE' id='delete-exercise' />
                <Label htmlFor='delete-exercise'>
                  Delete test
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
              {removeMutation.isPending
                ? 'Removing…'
                : isRemovalRecoveryPending
                  ? 'Reloading topic…'
                  : 'Confirm removal'}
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
        <div role='alert' className='text-destructive text-sm'>
          <p>{copyError}</p>
          <Button
            variant='outline'
            onClick={() => {
              setCopyError(null)
              void Promise.allSettled([sources.refetch(), topic.refetch()])
            }}
          >
            Reload and try again
          </Button>
        </div>
      )}

      {sources.isPending ? (
        <LearningTopicCatalogSkeleton label='tests to add' />
      ) : sources.isError ? (
        <WidgetErrorState
          title='Could not load tests'
          description={sources.error.message}
          onRetry={() => void sources.refetch()}
        />
      ) : sources.data.items.length === 0 ? (
        <EmptyState
          title={totalCount > 0 ? 'No tests on this page' : 'No matching tests'}
          description={
            totalCount > 0
              ? 'The available test sources changed after this page was opened.'
              : 'Try another search, clear the filters, or create your own test.'
          }
          action={
            <Button
              variant='outline'
              onClick={() =>
                totalCount > 0
                  ? void setFilters({ page: pageCount })
                  : void setFilters({
                      search: '',
                      englishLevel: null,
                      sort: 'NEWEST',
                      page: 1,
                    })
              }
            >
              {totalCount > 0 ? 'Go to last page' : 'Clear filters'}
            </Button>
          }
        />
      ) : (
        <>
          <p className='text-muted-foreground text-sm' aria-live='polite'>
            {totalCount.toLocaleString()}{' '}
            {totalCount === 1 ? 'available source' : 'available sources'}
          </p>
          <ul className='grid gap-4 md:grid-cols-2'>
            {sources.data.items.map((source) => {
              const isSelected =
                source.testId === filters.sourceTestId &&
                source.snapshot === selectedSnapshot
              const sourceLabel =
                source.snapshot === 'DRAFT'
                  ? 'Your draft'
                  : source.isOwnedByActor
                    ? 'Your published version'
                    : 'Public test'
              return (
                <li key={`${source.testId}:${source.snapshot}`}>
                  <Card className='h-full gap-0 py-0'>
                    <CardHeader className='gap-2 p-5'>
                      <h2 className='text-lg font-semibold'>
                        {source.title.trim() || 'Untitled test'}
                      </h2>
                      {source.description && (
                        <p className='text-muted-foreground text-sm'>
                          {source.description}
                        </p>
                      )}
                    </CardHeader>
                    <CardContent className='flex flex-wrap gap-2 px-5 pb-4'>
                      <span className='bg-muted rounded-full px-2.5 py-1 text-xs font-medium'>
                        {sourceLabel}
                      </span>
                      <span className='bg-muted rounded-full px-2.5 py-1 text-xs font-medium'>
                        {source.englishLevel ?? 'No level'}
                      </span>
                      <span className='text-muted-foreground px-1 py-1 text-xs'>
                        Revision {source.revision}
                      </span>
                    </CardContent>
                    <CardFooter className='border-t p-4'>
                      <Button
                        variant={isSelected ? 'secondary' : 'outline'}
                        disabled={copyMutation.isPending}
                        aria-pressed={isSelected}
                        onClick={() => {
                          selectSnapshot(
                            {
                              testId: source.testId,
                              revision: source.revision,
                            },
                            source.snapshot
                          )
                        }}
                      >
                        {topic.data.exercises.some(
                          (exercise) =>
                            exercise.testId === source.testId &&
                            exercise.draftPosition !== null
                        )
                          ? 'Selected'
                          : 'Select version'}
                      </Button>
                    </CardFooter>
                  </Card>
                </li>
              )
            })}
          </ul>
          <nav
            aria-label='Test source pages'
            className='flex items-center justify-between gap-4'
          >
            <Button
              variant='outline'
              disabled={currentPage <= 1}
              onClick={() => void setFilters({ page: currentPage - 1 })}
            >
              Previous page
            </Button>
            <p className='text-muted-foreground text-sm' aria-live='polite'>
              Page {currentPage} of {pageCount}
            </p>
            <Button
              variant='outline'
              disabled={currentPage >= pageCount}
              onClick={() => void setFilters({ page: currentPage + 1 })}
            >
              Next page
            </Button>
          </nav>
        </>
      )}
    </main>
  )
}
