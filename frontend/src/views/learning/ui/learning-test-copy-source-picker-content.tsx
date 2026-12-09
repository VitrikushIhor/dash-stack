import type { FormEvent } from 'react'
import { Button } from '@/shared/ui/core/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/shared/ui/core/card'
import { Input } from '@/shared/ui/core/input'
import { Label } from '@/shared/ui/core/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import { EmptyState, WidgetErrorState } from '@/shared/ui/feedback'
import {
  type LearningTestCopySourceEnglishLevel,
  type LearningTestCopySourceFilters,
  type LearningTestCopySourceSnapshot,
  type LearningTestCopySourceSort,
  learningTestCopySourceEnglishLevels,
  learningTestCopySourceSorts,
} from '../model/learning-test-copy-source-search-params'
import { LearningTopicCatalogSkeleton } from './skeletons/learning-topic-catalog-skeleton'

export type LearningCopySource = {
  testId: string
  snapshot: LearningTestCopySourceSnapshot
  revision: number
  title: string
  description: string
  englishLevel: LearningTestCopySourceEnglishLevel | null
  isOwnedByActor: boolean
}

type SourceQuery = {
  data:
    | {
        items: readonly LearningCopySource[]
        totalCount: number
        pageSize: number
      }
    | undefined
  isPending: boolean
  isError: boolean
  error: Error | null
  refetch: () => unknown
}

type TopicExercise = {
  testId: string
  title: string | null
  draftPosition: number | null
  publishedPosition: number | null
}

export function CopySourceFilters({
  filters,
  isSearchPending,
  onSearchSubmit,
  onEnglishLevelChange,
  onSortChange,
}: {
  filters: Pick<
    LearningTestCopySourceFilters,
    'search' | 'englishLevel' | 'sort'
  >
  isSearchPending: boolean
  onSearchSubmit: (event: FormEvent<HTMLFormElement>) => void
  onEnglishLevelChange: (value: string) => void
  onSortChange: (value: string) => void
}) {
  return (
    <section aria-label='Test copy source filters' className='space-y-4'>
      <form
        key={filters.search}
        className='flex flex-col gap-2 sm:flex-row'
        onSubmit={onSearchSubmit}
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
            onValueChange={onEnglishLevelChange}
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
          <Select value={filters.sort} onValueChange={onSortChange}>
            <SelectTrigger
              id='learning-copy-source-sort'
              aria-label='Sort tests'
              className='w-full'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {learningTestCopySourceSorts.map((sort) => (
                <SelectItem key={sort} value={sort}>
                  {formatSortLabel(sort)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </section>
  )
}

export function SelectedCopySource({
  testId,
  snapshot,
  source,
  revision,
  isCopyPending,
  onClear,
  onAdd,
}: {
  testId: string
  snapshot: LearningTestCopySourceSnapshot
  source: LearningCopySource | undefined
  revision: number | null
  isCopyPending: boolean
  onClear: () => void
  onAdd: (source: {
    testId: string
    snapshot: LearningTestCopySourceSnapshot
    revision: number
  }) => void
}) {
  return (
    <section
      aria-label='Selected test source'
      className='bg-muted/50 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between'
    >
      <div>
        <p className='text-sm font-medium'>Selected source</p>
        {source ? (
          <>
            <p>{source.title || 'Untitled test'}</p>
            <p className='text-muted-foreground text-sm'>
              {getSourceLabel(source)} {' · revision '} {source.revision}
            </p>
          </>
        ) : (
          <p className='text-muted-foreground text-sm'>
            Selected source {testId} ({snapshot}); metadata is outside the
            current results page. Revision {revision ?? 'unavailable'}.
          </p>
        )}
      </div>
      <Button variant='outline' onClick={onClear}>
        Clear selection
      </Button>
      {revision !== null && (
        <Button
          disabled={isCopyPending}
          onClick={() => onAdd({ testId, snapshot, revision })}
        >
          {isCopyPending ? 'Adding…' : 'Add selected source'}
        </Button>
      )}
    </section>
  )
}

export function TopicExerciseList({
  exercises,
  isRemovalPending,
  onRemove,
}: {
  exercises: readonly TopicExercise[]
  isRemovalPending: boolean
  onRemove: (exercise: TopicExercise) => void
}) {
  return (
    <section aria-label='Current topic exercises' className='space-y-2'>
      <h2 className='text-lg font-semibold'>Exercises in this topic</h2>
      {exercises.length === 0 ? (
        <p className='text-muted-foreground text-sm'>
          No exercises have been added yet.
        </p>
      ) : (
        <ol className='space-y-2'>
          {exercises.map((exercise) => (
            <li
              key={exercise.testId}
              className='flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between'
            >
              <div className='flex flex-wrap items-center gap-2'>
                <span>{exercise.title?.trim() || 'Untitled exercise'}</span>
                {exercise.publishedPosition !== null && (
                  <span className='text-muted-foreground text-sm'>
                    Published
                  </span>
                )}
                {exercise.draftPosition === null &&
                  exercise.publishedPosition !== null && (
                    <span className='text-muted-foreground text-sm'>
                      Not in the current draft
                    </span>
                  )}
              </div>
              {exercise.draftPosition !== null && (
                <Button
                  type='button'
                  variant='outline'
                  disabled={isRemovalPending}
                  onClick={() => onRemove(exercise)}
                >
                  Remove exercise
                </Button>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export function CopySourceResults({
  sources,
  selectedTestId,
  selectedSnapshot,
  exercises,
  isCopyPending,
  currentPage,
  pageCount,
  onSelect,
  onPageChange,
  onResetFilters,
  onGoToLastPage,
}: {
  sources: SourceQuery
  selectedTestId: string | null
  selectedSnapshot: LearningTestCopySourceSnapshot | null
  exercises: readonly TopicExercise[]
  isCopyPending: boolean
  currentPage: number
  pageCount: number
  onSelect: (source: LearningCopySource) => void
  onPageChange: (page: number) => void
  onResetFilters: () => void
  onGoToLastPage: (page: number) => void
}) {
  if (sources.isPending) {
    return <LearningTopicCatalogSkeleton label='tests to add' />
  }

  if (sources.isError || sources.data === undefined) {
    return (
      <WidgetErrorState
        title='Could not load tests'
        description={sources.error?.message ?? 'Could not load tests.'}
        onRetry={() => void sources.refetch()}
      />
    )
  }

  const { items, totalCount } = sources.data
  if (items.length === 0) {
    return (
      <CopySourceEmptyState
        totalCount={totalCount}
        pageCount={pageCount}
        onResetFilters={onResetFilters}
        onGoToLastPage={onGoToLastPage}
      />
    )
  }

  return (
    <>
      <p className='text-muted-foreground text-sm' aria-live='polite'>
        {totalCount.toLocaleString()} {formatSourceCount(totalCount)}
      </p>
      <ul className='grid gap-4 md:grid-cols-2'>
        {items.map((source) => (
          <CopySourceCard
            key={`${source.testId}:${source.snapshot}`}
            source={source}
            selectedTestId={selectedTestId}
            selectedSnapshot={selectedSnapshot}
            exercises={exercises}
            isCopyPending={isCopyPending}
            onSelect={onSelect}
          />
        ))}
      </ul>
      <nav
        aria-label='Test source pages'
        className='flex items-center justify-between gap-4'
      >
        <Button
          variant='outline'
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          Previous page
        </Button>
        <p className='text-muted-foreground text-sm' aria-live='polite'>
          Page {currentPage} of {pageCount}
        </p>
        <Button
          variant='outline'
          disabled={currentPage >= pageCount}
          onClick={() => onPageChange(currentPage + 1)}
        >
          Next page
        </Button>
      </nav>
    </>
  )
}

function CopySourceEmptyState({
  totalCount,
  pageCount,
  onResetFilters,
  onGoToLastPage,
}: {
  totalCount: number
  pageCount: number
  onResetFilters: () => void
  onGoToLastPage: (page: number) => void
}) {
  const isStalePage = totalCount > 0
  const title = isStalePage ? 'No tests on this page' : 'No matching tests'
  const description = isStalePage
    ? 'The available test sources changed after this page was opened.'
    : 'Try another search, clear the filters, or create your own test.'

  return (
    <EmptyState
      title={title}
      description={description}
      action={
        <Button
          variant='outline'
          onClick={() => {
            if (isStalePage) onGoToLastPage(pageCount)
            else onResetFilters()
          }}
        >
          {isStalePage ? 'Go to last page' : 'Clear filters'}
        </Button>
      }
    />
  )
}

function CopySourceCard({
  source,
  selectedTestId,
  selectedSnapshot,
  exercises,
  isCopyPending,
  onSelect,
}: {
  source: LearningCopySource
  selectedTestId: string | null
  selectedSnapshot: LearningTestCopySourceSnapshot | null
  exercises: readonly TopicExercise[]
  isCopyPending: boolean
  onSelect: (source: LearningCopySource) => void
}) {
  const isSelected =
    source.testId === selectedTestId && source.snapshot === selectedSnapshot
  const selectLabel = exercises.some(
    (exercise) =>
      exercise.testId === source.testId && exercise.draftPosition !== null
  )
    ? 'Selected'
    : 'Select version'

  return (
    <li>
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
            {getSourceLabel(source)}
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
            disabled={isCopyPending}
            aria-pressed={isSelected}
            onClick={() => onSelect(source)}
          >
            {selectLabel}
          </Button>
        </CardFooter>
      </Card>
    </li>
  )
}

function getSourceLabel(source: LearningCopySource): string {
  if (source.snapshot === 'DRAFT') return 'Your draft'
  if (source.isOwnedByActor) return 'Your published version'
  return 'Public test'
}

function formatSourceCount(count: number): string {
  return count === 1 ? 'available source' : 'available sources'
}

function formatSortLabel(sort: LearningTestCopySourceSort): string {
  if (sort === 'MOST_VIEWED') return 'Most viewed'
  if (sort === 'TITLE') return 'Title'
  return 'Newest'
}
