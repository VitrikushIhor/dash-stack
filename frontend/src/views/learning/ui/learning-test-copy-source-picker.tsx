'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Search } from 'lucide-react'
import {
  type LearningTestCopySourceEnglishLevelFilter,
  type LearningTestCopySourceSort,
} from '@/shared/api/learning-graphql'
import { Button } from '@/shared/ui/core/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/core/dialog'
import { Input } from '@/shared/ui/core/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import { useLearningTestCopySources } from '../api/queries/use-learning-test-copy-sources'
import type { topicAuthoringApi } from '../api/topic-authoring-api'
import { learningErrorMessage } from '../model/learning-errors'

type CopySource = Awaited<
  ReturnType<typeof topicAuthoringApi.searchCopySources>
>['items'][number]
type CopySourcesPage = Awaited<
  ReturnType<typeof topicAuthoringApi.searchCopySources>
>
type CopySourcesQuery = ReturnType<typeof useLearningTestCopySources>

const ALL_LEVELS = 'ALL'
type LevelFilter = LearningTestCopySourceEnglishLevelFilter | typeof ALL_LEVELS

const FIRST_PAGE = 1
const PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 300
const DEFAULT_SORT: LearningTestCopySourceSort = 'NEWEST'

const levelOptions: readonly { value: LevelFilter; label: string }[] = [
  { value: ALL_LEVELS, label: 'All levels' },
  { value: 'NONE', label: 'No level' },
  { value: 'A1', label: 'A1' },
  { value: 'A2', label: 'A2' },
  { value: 'B1', label: 'B1' },
  { value: 'B2', label: 'B2' },
  { value: 'C1', label: 'C1' },
  { value: 'C2', label: 'C2' },
]
const levelValues: readonly string[] = levelOptions.map(
  (option) => option.value
)
const sortOptions: readonly {
  value: LearningTestCopySourceSort
  label: string
}[] = [
  { value: 'NEWEST', label: 'Newest' },
  { value: 'MOST_VIEWED', label: 'Most viewed' },
  { value: 'TITLE', label: 'Title' },
]
const sortValues: readonly string[] = sortOptions.map((option) => option.value)

function isLevelFilter(value: string): value is LevelFilter {
  return levelValues.includes(value)
}

function isSort(value: string): value is LearningTestCopySourceSort {
  return sortValues.includes(value)
}

function isSameSource(pending: CopySource | null, source: CopySource): boolean {
  if (pending?.testId !== source.testId) return false
  return (
    pending.snapshot === source.snapshot && pending.revision === source.revision
  )
}

function sourceSummary(source: CopySource): string {
  const owner = source.isOwnedByActor ? 'Your test' : 'Public test'
  const snapshot =
    source.snapshot === 'DRAFT' ? 'Current draft' : 'Published version'
  const level = source.englishLevel ?? 'No level'
  return `${owner} · ${snapshot} · ${level}`
}

function totalPagesOf(page: CopySourcesPage | undefined): number {
  if (!page) return FIRST_PAGE
  return Math.max(FIRST_PAGE, Math.ceil(page.totalCount / PAGE_SIZE))
}

function CopySourceItem({
  source,
  copyDisabled,
  showSpinner,
  onCopy,
}: {
  source: CopySource
  copyDisabled: boolean
  showSpinner: boolean
  onCopy: (source: CopySource) => void
}) {
  return (
    <li className='flex flex-wrap items-center justify-between gap-3 p-3'>
      <div className='min-w-0 flex-1'>
        <p className='truncate font-medium'>{source.title}</p>
        <p className='text-muted-foreground mt-1 line-clamp-2 text-sm'>
          {source.description || 'No description'}
        </p>
        <p className='text-muted-foreground mt-1 text-xs'>
          {sourceSummary(source)}
        </p>
      </div>
      <Button
        type='button'
        variant='outline'
        disabled={copyDisabled}
        onClick={() => onCopy(source)}
      >
        {showSpinner && (
          <Loader2 className='size-4 animate-spin' aria-hidden='true' />
        )}
        Copy to topic
      </Button>
    </li>
  )
}

function CopySourcesPageView({
  result,
  page,
  setPage,
  disabled,
  pendingCopy,
  isCopying,
  onCopy,
}: {
  result: CopySourcesPage
  page: number
  setPage: (update: (current: number) => number) => void
  disabled: boolean
  pendingCopy: CopySource | null
  isCopying: boolean
  onCopy: (source: CopySource) => void
}) {
  const totalPages = totalPagesOf(result)
  const copyDisabled = [disabled, isCopying, pendingCopy !== null].some(Boolean)
  return (
    <>
      {result.items.length > 0 ? (
        <ul className='divide-y rounded-md border'>
          {result.items.map((source) => (
            <CopySourceItem
              key={`${source.testId}:${source.snapshot}`}
              source={source}
              copyDisabled={copyDisabled}
              showSpinner={isCopying && isSameSource(pendingCopy, source)}
              onCopy={onCopy}
            />
          ))}
        </ul>
      ) : (
        <p className='text-muted-foreground rounded-md border border-dashed p-6 text-center text-sm'>
          No tests on this page. Go to the previous page or change the filters.
        </p>
      )}
      <div className='flex items-center justify-between gap-3'>
        <p className='text-muted-foreground text-sm'>
          {result.totalCount} test{result.totalCount === 1 ? '' : 's'} · Page{' '}
          {result.page} of {totalPages}
        </p>
        <div className='flex gap-2'>
          <Button
            type='button'
            variant='outline'
            disabled={page <= FIRST_PAGE || isCopying}
            onClick={() => setPage((current) => current - 1)}
          >
            Previous
          </Button>
          <Button
            type='button'
            variant='outline'
            disabled={page >= totalPages || isCopying}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </>
  )
}

function CopySourcesResults({
  query,
  ...pageProps
}: Omit<Parameters<typeof CopySourcesPageView>[0], 'result'> & {
  query: CopySourcesQuery
}) {
  if (query.isPending) {
    return (
      <output className='text-muted-foreground flex items-center gap-2 py-8 text-sm'>
        <Loader2 className='size-4 animate-spin' aria-hidden='true' />
        Searching tests…
      </output>
    )
  }
  if (query.isError) {
    return (
      <section role='alert' className='rounded-md border p-4'>
        <p className='text-sm'>
          {learningErrorMessage(
            query.error,
            'Tests could not be loaded. Try again.'
          )}
        </p>
        <Button
          className='mt-3'
          type='button'
          variant='outline'
          onClick={() => query.refetch()}
        >
          Retry search
        </Button>
      </section>
    )
  }
  if (!query.data) {
    return (
      <p className='text-muted-foreground rounded-md border border-dashed p-6 text-center text-sm'>
        No tests match these filters.
      </p>
    )
  }
  return <CopySourcesPageView result={query.data} {...pageProps} />
}

function PendingCopyNotice({
  pendingCopy,
  isCopying,
  disabled,
  onRetry,
}: {
  pendingCopy: CopySource | null
  isCopying: boolean
  disabled: boolean
  onRetry: () => void
}) {
  if (!pendingCopy) return null
  if (isCopying) {
    return (
      <output className='text-muted-foreground flex items-center gap-2 text-sm'>
        <Loader2 className='size-4 animate-spin' aria-hidden='true' />
        Copying exercise…
      </output>
    )
  }
  return (
    <div className='flex items-center justify-between gap-3 rounded-md border p-3'>
      <output className='text-muted-foreground text-sm'>
        The previous copy did not receive a response. Retry the same operation
        to safely check its result.
      </output>
      <Button
        type='button'
        variant='outline'
        disabled={disabled}
        onClick={onRetry}
      >
        Retry pending copy
      </Button>
    </div>
  )
}

export function LearningTestCopySourcePicker({
  actorId,
  disabled,
  pendingCopy,
  exerciseCount,
  isCopying,
  onCopy,
}: {
  actorId: string
  disabled: boolean
  pendingCopy: CopySource | null
  exerciseCount: number
  isCopying: boolean
  onCopy: (source?: CopySource) => void
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [settledSearch, setSettledSearch] = useState('')
  const [level, setLevel] = useState<LevelFilter>(ALL_LEVELS)
  const [sort, setSort] = useState<LearningTestCopySourceSort>(DEFAULT_SORT)
  const [page, setPage] = useState(FIRST_PAGE)
  const previousExerciseCount = useRef(exerciseCount)
  const previousSearch = useRef(search)

  useEffect(() => {
    if (exerciseCount > previousExerciseCount.current) setOpen(false)
    previousExerciseCount.current = exerciseCount
  }, [exerciseCount])

  useEffect(() => {
    if (previousSearch.current === search) return
    previousSearch.current = search
    const timeout = window.setTimeout(() => {
      setSettledSearch(search.trim())
      setPage(FIRST_PAGE)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timeout)
  }, [search])

  const query = useLearningTestCopySources(
    actorId,
    {
      search: settledSearch,
      englishLevel: level === ALL_LEVELS ? null : level,
      sort,
      page,
      pageSize: PAGE_SIZE,
    },
    open
  )

  return (
    <div className='flex flex-wrap items-center gap-2'>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button type='button' variant='outline' disabled={disabled}>
            <Search className='size-4' aria-hidden='true' />
            Add exercise
          </Button>
        </DialogTrigger>
        <DialogContent className='max-h-[85vh] max-w-2xl overflow-y-auto'>
          <DialogHeader>
            <DialogTitle>Add an exercise</DialogTitle>
            <DialogDescription>
              Choose one of your drafts or published tests, or reuse a public
              test. A separate copy will be added to this topic.
            </DialogDescription>
          </DialogHeader>

          <div className='grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_10rem]'>
            <label className='space-y-1 text-sm'>
              <span>Search tests</span>
              <Input
                aria-label='Search tests'
                value={search}
                onChange={(event) => {
                  setSearch(event.currentTarget.value)
                  setPage(FIRST_PAGE)
                }}
                placeholder='Title or description'
              />
            </label>
            <label className='space-y-1 text-sm'>
              <span>English level</span>
              <Select
                value={level}
                onValueChange={(value) => {
                  if (!isLevelFilter(value)) return
                  setLevel(value)
                  setPage(FIRST_PAGE)
                }}
              >
                <SelectTrigger aria-label='Filter by English level'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {levelOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className='space-y-1 text-sm'>
              <span>Sort by</span>
              <Select
                value={sort}
                onValueChange={(value) => {
                  if (!isSort(value)) return
                  setSort(value)
                  setPage(FIRST_PAGE)
                }}
              >
                <SelectTrigger aria-label='Sort tests'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sortOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          </div>

          <CopySourcesResults
            query={query}
            page={page}
            setPage={setPage}
            disabled={disabled}
            pendingCopy={pendingCopy}
            isCopying={isCopying}
            onCopy={onCopy}
          />
          <PendingCopyNotice
            pendingCopy={pendingCopy}
            isCopying={isCopying}
            disabled={disabled}
            onRetry={() => onCopy()}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
