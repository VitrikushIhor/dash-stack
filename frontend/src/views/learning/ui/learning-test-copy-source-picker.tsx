'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Search } from 'lucide-react'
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
import type {
  LearningTestCopySourceEnglishLevelFilter,
  LearningTestCopySourceSort,
} from '../api/generated/graphql'
import { useLearningTestCopySources } from '../api/queries/use-learning-test-copy-sources'
import type { topicAuthoringApi } from '../api/topic-authoring-api'
import { learningErrorMessage } from '../model/learning-errors'

type CopySource = Awaited<
  ReturnType<typeof topicAuthoringApi.searchCopySources>
>['items'][number]
type LevelFilter = LearningTestCopySourceEnglishLevelFilter | 'ALL'

const pageSize = 20
const levelOptions: readonly { value: LevelFilter; label: string }[] = [
  { value: 'ALL', label: 'All levels' },
  { value: 'NONE', label: 'No level' },
  { value: 'A1', label: 'A1' },
  { value: 'A2', label: 'A2' },
  { value: 'B1', label: 'B1' },
  { value: 'B2', label: 'B2' },
  { value: 'C1', label: 'C1' },
  { value: 'C2', label: 'C2' },
]
const sortOptions: readonly LearningTestCopySourceSort[] = [
  'NEWEST',
  'MOST_VIEWED',
  'TITLE',
]

function isLevelFilter(value: string): value is LevelFilter {
  return levelOptions.some((option) => option.value === value)
}

function isSort(value: string): value is LearningTestCopySourceSort {
  return sortOptions.some((option) => option === value)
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
  const [level, setLevel] = useState<LevelFilter>('ALL')
  const [sort, setSort] = useState<LearningTestCopySourceSort>('NEWEST')
  const [page, setPage] = useState(1)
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
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timeout)
  }, [search])

  const query = useLearningTestCopySources(
    actorId,
    {
      search: settledSearch,
      englishLevel: level === 'ALL' ? null : level,
      sort,
      page,
      pageSize,
    },
    open
  )
  const result = query.data
  const totalPages = result
    ? Math.max(1, Math.ceil(result.totalCount / pageSize))
    : 1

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
                  setPage(1)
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
                  setPage(1)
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
                  setPage(1)
                }}
              >
                <SelectTrigger aria-label='Sort tests'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='NEWEST'>Newest</SelectItem>
                  <SelectItem value='MOST_VIEWED'>Most viewed</SelectItem>
                  <SelectItem value='TITLE'>Title</SelectItem>
                </SelectContent>
              </Select>
            </label>
          </div>

          {query.isPending ? (
            <div
              role='status'
              className='text-muted-foreground flex items-center gap-2 py-8 text-sm'
            >
              <Loader2 className='size-4 animate-spin' aria-hidden='true' />
              Searching tests…
            </div>
          ) : query.isError ? (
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
                onClick={() => void query.refetch()}
              >
                Retry search
              </Button>
            </section>
          ) : result ? (
            <>
              {result.items.length > 0 ? (
                <ul className='divide-y rounded-md border'>
                  {result.items.map((source) => {
                    const isPendingSource =
                      pendingCopy?.testId === source.testId &&
                      pendingCopy.snapshot === source.snapshot &&
                      pendingCopy.revision === source.revision
                    return (
                      <li
                        key={`${source.testId}:${source.snapshot}`}
                        className='flex flex-wrap items-center justify-between gap-3 p-3'
                      >
                        <div className='min-w-0 flex-1'>
                          <p className='truncate font-medium'>{source.title}</p>
                          <p className='text-muted-foreground mt-1 line-clamp-2 text-sm'>
                            {source.description || 'No description'}
                          </p>
                          <p className='text-muted-foreground mt-1 text-xs'>
                            {source.isOwnedByActor
                              ? 'Your test'
                              : 'Public test'}
                            {' · '}
                            {source.snapshot === 'DRAFT'
                              ? 'Current draft'
                              : 'Published version'}
                            {source.englishLevel
                              ? ` · ${source.englishLevel}`
                              : ' · No level'}
                          </p>
                        </div>
                        <Button
                          type='button'
                          variant='outline'
                          disabled={
                            disabled || isCopying || pendingCopy !== null
                          }
                          onClick={() => onCopy(source)}
                        >
                          {isPendingSource && isCopying && (
                            <Loader2
                              className='size-4 animate-spin'
                              aria-hidden='true'
                            />
                          )}
                          Copy to topic
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className='text-muted-foreground rounded-md border border-dashed p-6 text-center text-sm'>
                  No tests on this page. Go to the previous page or change the
                  filters.
                </p>
              )}
              <div className='flex items-center justify-between gap-3'>
                <p className='text-muted-foreground text-sm'>
                  {result.totalCount} test{result.totalCount === 1 ? '' : 's'} ·
                  Page {result.page} of {totalPages}
                </p>
                <div className='flex gap-2'>
                  <Button
                    type='button'
                    variant='outline'
                    disabled={page <= 1 || isCopying}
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
          ) : (
            <p className='text-muted-foreground rounded-md border border-dashed p-6 text-center text-sm'>
              No tests match these filters.
            </p>
          )}
          {pendingCopy && isCopying ? (
            <p
              role='status'
              className='text-muted-foreground flex items-center gap-2 text-sm'
            >
              <Loader2 className='size-4 animate-spin' aria-hidden='true' />
              Copying exercise…
            </p>
          ) : pendingCopy ? (
            <div className='flex items-center justify-between gap-3 rounded-md border p-3'>
              <p role='status' className='text-muted-foreground text-sm'>
                The previous copy did not receive a response. Retry the same
                operation to safely check its result.
              </p>
              <Button
                type='button'
                variant='outline'
                disabled={disabled}
                onClick={() => onCopy()}
              >
                Retry pending copy
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
