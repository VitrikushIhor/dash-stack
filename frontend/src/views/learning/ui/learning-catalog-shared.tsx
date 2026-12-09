import type { FormEventHandler } from 'react'
import Link from 'next/link'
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
import { LearningTopicCatalogSkeleton } from './skeletons/learning-topic-catalog-skeleton'

export type LearningCatalogItem = {
  id: string
  title: string
  description: string
  englishLevel: string | null
  pageOpenCount: number
}

export type LearningCatalogPageData = {
  items: readonly LearningCatalogItem[]
  totalCount: number
  pageSize: number
}

export type LearningCatalogQuery = {
  data: LearningCatalogPageData | null
  isPending: boolean
  isError: boolean
  error: Error | null
  refetch: () => unknown
}

export type LearningCatalogFiltersValue = {
  search: string
  englishLevel: string | null
  sort: string
}

export type LearningCatalogOption = {
  value: string
  label: string
}

type LearningCatalogInputQuery<T> = {
  data:
    | {
        items: readonly T[]
        totalCount: number
        pageSize: number
      }
    | null
    | undefined
  isPending: boolean
  isError: boolean
  error: Error | null
  refetch: () => unknown
}

export function normalizeLearningCatalogQuery<T>(
  query: LearningCatalogInputQuery<T>,
  mapItem: (item: T) => LearningCatalogItem
): LearningCatalogQuery {
  const data = query.data
  return {
    isPending: query.isPending,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    data:
      data == null
        ? null
        : {
            items: data.items.map(mapItem),
            totalCount: data.totalCount,
            pageSize: data.pageSize,
          },
  }
}

export function LearningCatalogFilters({
  resource,
  filters,
  isSearchPending,
  levelOptions,
  sortOptions,
  onSearchSubmit,
  onEnglishLevelChange,
  onSortChange,
}: {
  resource: 'tests' | 'topics'
  filters: LearningCatalogFiltersValue
  isSearchPending: boolean
  levelOptions: readonly LearningCatalogOption[]
  sortOptions: readonly LearningCatalogOption[]
  onSearchSubmit: FormEventHandler<HTMLFormElement>
  onEnglishLevelChange: (value: string) => void
  onSortChange: (value: string) => void
}) {
  const singular = resource === 'tests' ? 'test' : 'topic'
  const label = `${singular[0]?.toUpperCase()}${singular.slice(1)}`

  return (
    <section aria-label={`${label} catalog filters`} className='space-y-4'>
      <form
        key={filters.search}
        className='flex flex-col gap-2 sm:flex-row'
        onSubmit={onSearchSubmit}
      >
        <Input
          name='search'
          type='search'
          aria-label={`Search ${resource}`}
          defaultValue={filters.search}
          placeholder={`Search ${singular} titles and descriptions`}
          className='sm:max-w-xl'
        />
        <Button type='submit' disabled={isSearchPending}>
          Search
        </Button>
      </form>

      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='space-y-2'>
          <Label htmlFor={`learning-${singular}-level`}>English level</Label>
          <Select
            value={filters.englishLevel ?? 'ALL'}
            onValueChange={onEnglishLevelChange}
          >
            <SelectTrigger
              id={`learning-${singular}-level`}
              aria-label='English level'
              className='w-full'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='ALL'>All levels</SelectItem>
              {levelOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className='space-y-2'>
          <Label htmlFor={`learning-${singular}-sort`}>Sort {resource}</Label>
          <Select value={filters.sort} onValueChange={onSortChange}>
            <SelectTrigger
              id={`learning-${singular}-sort`}
              aria-label={`Sort ${resource}`}
              className='w-full'
            >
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
        </div>
      </div>
    </section>
  )
}

export function LearningCatalogResults({
  resource,
  query,
  currentPage,
  onRetry,
  onResetFilters,
  onGoToLastPage,
  onPageChange,
}: {
  resource: 'tests' | 'topics'
  query: LearningCatalogQuery
  currentPage: number
  onRetry: () => void
  onResetFilters: () => void
  onGoToLastPage: (page: number) => void
  onPageChange: (page: number) => void
}) {
  const singular = resource === 'tests' ? 'test' : 'topic'
  const label = `${singular[0]?.toUpperCase()}${singular.slice(1)}`

  if (query.isPending) {
    return <LearningTopicCatalogSkeleton label={resource} />
  }

  if (query.isError || query.data === null) {
    return (
      <WidgetErrorState
        title={`Could not load ${resource}`}
        description={query.error?.message ?? `Could not load ${resource}.`}
        onRetry={onRetry}
      />
    )
  }

  const { items, totalCount, pageSize } = query.data
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize))

  if (items.length === 0) {
    let emptyTitle = `No ${resource} found`
    let emptyDescription = 'Try another search or clear the selected filters.'
    let emptyAction = onResetFilters
    let emptyActionLabel = 'Clear filters'

    if (totalCount > 0) {
      emptyTitle = `No ${resource} on this page`
      emptyDescription = 'The catalog changed after this page was opened.'
      emptyAction = () => onGoToLastPage(pageCount)
      emptyActionLabel = 'Go to last page'
    }

    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={
          <Button variant='outline' onClick={emptyAction}>
            {emptyActionLabel}
          </Button>
        }
      />
    )
  }

  const testBasePath = '/learning/tests'
  const topicBasePath = '/learning/topics'
  const basePath = resource === 'tests' ? testBasePath : topicBasePath

  return (
    <>
      <p className='text-muted-foreground text-sm' aria-live='polite'>
        {totalCount.toLocaleString()} {totalCount === 1 ? singular : resource}
      </p>
      <ul className='grid gap-4 md:grid-cols-2'>
        {items.map((item) => {
          const href = `${basePath}/${encodeURIComponent(item.id)}`
          return (
            <li key={item.id}>
              <Card className='h-full gap-0 py-0'>
                <CardHeader className='gap-2 p-5'>
                  <h2 className='text-lg font-semibold'>
                    <Link className='hover:underline' href={href}>
                      {item.title}
                    </Link>
                  </h2>
                  {item.description && (
                    <p className='text-muted-foreground text-sm'>
                      {item.description}
                    </p>
                  )}
                </CardHeader>
                <CardContent className='flex flex-wrap gap-2 px-5 pb-4'>
                  <span className='bg-muted rounded-full px-2.5 py-1 text-xs font-medium'>
                    {item.englishLevel ?? 'No level'}
                  </span>
                  <span className='text-muted-foreground px-1 py-1 text-xs'>
                    {formatViewCount(item.pageOpenCount)}
                  </span>
                </CardContent>
                <CardFooter className='border-t px-5 py-3'>
                  <Button asChild variant='outline' size='sm'>
                    <Link href={href}>Open {singular}</Link>
                  </Button>
                </CardFooter>
              </Card>
            </li>
          )
        })}
      </ul>

      <nav
        aria-label={`${label} catalog pages`}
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

function formatViewCount(count: number): string {
  return `${count.toLocaleString()} ${count === 1 ? 'view' : 'views'}`
}
