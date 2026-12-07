'use client'

import { type FormEvent, useState } from 'react'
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
import { useLearningTestCatalog } from '../api/queries/use-learning-test-catalog'
import {
  type LearningTestCatalogEnglishLevel,
  type LearningTestCatalogSort,
  learningTestCatalogEnglishLevels,
  learningTestCatalogSorts,
} from '../model/learning-test-catalog-search-params'
import { useLearningTestCatalogSearchParams } from '../model/use-learning-test-catalog-search-params'
import { LearningTopicCatalogSkeleton } from './skeletons/learning-topic-catalog-skeleton'

function parseEnglishLevel(
  value: string
): LearningTestCatalogEnglishLevel | undefined {
  return learningTestCatalogEnglishLevels.find((level) => level === value)
}

function parseSort(value: string): LearningTestCatalogSort | undefined {
  return learningTestCatalogSorts.find((sort) => sort === value)
}

function formatViewCount(count: number): string {
  return `${count.toLocaleString()} ${count === 1 ? 'view' : 'views'}`
}

export function LearningTestCatalogPage() {
  const [filters, setFilters] = useLearningTestCatalogSearchParams()
  const currentPage = Math.max(1, filters.page)
  const catalog = useLearningTestCatalog({ ...filters, page: currentPage })
  const totalCount = catalog.data?.totalCount ?? 0
  const pageSize = catalog.data?.pageSize ?? 20
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize))
  const [isSearchPending, setIsSearchPending] = useState(false)

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const search = new FormData(event.currentTarget).get('search')
    if (typeof search !== 'string') return
    setIsSearchPending(true)
    void setFilters({ search, page: 1 }).finally(() =>
      setIsSearchPending(false)
    )
  }

  function resetFilters() {
    void setFilters({ search: '', englishLevel: null, sort: 'NEWEST', page: 1 })
  }

  return (
    <main className='mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-6'>
      <header className='space-y-2'>
        <p className='text-muted-foreground text-sm'>Learning</p>
        <h1 className='text-3xl font-semibold'>Tests</h1>
        <p className='text-muted-foreground max-w-2xl'>
          Browse public tests, create your own, or explore tests in a topic.
        </p>
        <div className='flex flex-wrap gap-2 pt-2'>
          <Button asChild>
            <Link href='/learning/tests/new'>Create a test</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href='/learning/topics'>Browse topics</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href='/learning/tests/mine'>My tests</Link>
          </Button>
        </div>
      </header>

      <section aria-label='Test catalog filters' className='space-y-4'>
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
            <Label htmlFor='learning-test-level'>English level</Label>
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
                id='learning-test-level'
                aria-label='English level'
                className='w-full'
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='ALL'>All levels</SelectItem>
                <SelectItem value='NONE'>No level</SelectItem>
                {learningTestCatalogEnglishLevels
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
            <Label htmlFor='learning-test-sort'>Sort tests</Label>
            <Select
              value={filters.sort}
              onValueChange={(value) => {
                const sort = parseSort(value)
                if (sort === undefined) return
                void setFilters({ sort, page: 1 })
              }}
            >
              <SelectTrigger
                id='learning-test-sort'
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

      {catalog.isPending ? (
        <LearningTopicCatalogSkeleton label='tests' />
      ) : catalog.isError ? (
        <WidgetErrorState
          title='Could not load tests'
          description={catalog.error.message}
          onRetry={() => void catalog.refetch()}
        />
      ) : catalog.data.items.length === 0 ? (
        <EmptyState
          title={totalCount > 0 ? 'No tests on this page' : 'No tests found'}
          description={
            totalCount > 0
              ? 'The catalog changed after this page was opened.'
              : 'Try another search or clear the selected filters.'
          }
          action={
            <Button
              variant='outline'
              onClick={() =>
                totalCount > 0
                  ? void setFilters({ page: pageCount })
                  : resetFilters()
              }
            >
              {totalCount > 0 ? 'Go to last page' : 'Clear filters'}
            </Button>
          }
        />
      ) : (
        <>
          <p className='text-muted-foreground text-sm' aria-live='polite'>
            {totalCount.toLocaleString()} {totalCount === 1 ? 'test' : 'tests'}
          </p>
          <ul className='grid gap-4 md:grid-cols-2'>
            {catalog.data.items.map((test) => (
              <li key={test.testId}>
                <Card className='h-full gap-0 py-0'>
                  <CardHeader className='gap-2 p-5'>
                    <h2 className='text-lg font-semibold'>
                      <Link
                        className='hover:underline'
                        href={`/learning/tests/${encodeURIComponent(test.testId)}`}
                      >
                        {test.title}
                      </Link>
                    </h2>
                    {test.description && (
                      <p className='text-muted-foreground text-sm'>
                        {test.description}
                      </p>
                    )}
                  </CardHeader>
                  <CardContent className='flex flex-wrap gap-2 px-5 pb-4'>
                    <span className='bg-muted rounded-full px-2.5 py-1 text-xs font-medium'>
                      {test.englishLevel ?? 'No level'}
                    </span>
                    <span className='text-muted-foreground px-1 py-1 text-xs'>
                      {formatViewCount(test.pageOpenCount)}
                    </span>
                  </CardContent>
                  <CardFooter className='border-t px-5 py-3'>
                    <Button asChild variant='outline' size='sm'>
                      <Link
                        href={`/learning/tests/${encodeURIComponent(test.testId)}`}
                      >
                        Open test
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              </li>
            ))}
          </ul>

          <nav
            aria-label='Test catalog pages'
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
