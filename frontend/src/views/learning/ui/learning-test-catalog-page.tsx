'use client'

import { type FormEvent, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/shared/ui/core/button'
import { useLearningTestCatalog } from '../api/queries/use-learning-test-catalog'
import {
  type LearningTestCatalogEnglishLevel,
  type LearningTestCatalogSort,
  learningTestCatalogEnglishLevels,
  learningTestCatalogSorts,
} from '../model/learning-test-catalog-search-params'
import { useLearningTestCatalogSearchParams } from '../model/use-learning-test-catalog-search-params'
import {
  LearningCatalogFilters,
  type LearningCatalogOption,
  type LearningCatalogQuery,
  LearningCatalogResults,
} from './learning-catalog-shared'

const levelOptions = learningTestCatalogEnglishLevels.map((level) => ({
  value: level,
  label: level === 'NONE' ? 'No level' : level,
})) satisfies readonly LearningCatalogOption[]

const sortOptions = [
  { value: 'NEWEST', label: 'Newest' },
  { value: 'MOST_VIEWED', label: 'Most viewed' },
  { value: 'TITLE', label: 'Title' },
] satisfies readonly LearningCatalogOption[]

function parseEnglishLevel(
  value: string
): LearningTestCatalogEnglishLevel | undefined {
  return learningTestCatalogEnglishLevels.find((level) => level === value)
}

function parseSort(value: string): LearningTestCatalogSort | undefined {
  return learningTestCatalogSorts.find((sort) => sort === value)
}

export function LearningTestCatalogPage() {
  const [filters, setFilters] = useLearningTestCatalogSearchParams()
  const currentPage = Math.max(1, filters.page)
  const catalog = useLearningTestCatalog({ ...filters, page: currentPage })
  const [isSearchPending, setIsSearchPending] = useState(false)
  const catalogData = catalog.data
  const catalogQuery: LearningCatalogQuery = {
    isPending: catalog.isPending,
    isError: catalog.isError,
    error: catalog.error,
    refetch: catalog.refetch,
    data:
      catalogData == null
        ? null
        : {
            items: catalogData.items.map((test) => ({
              id: test.testId,
              title: test.title,
              description: test.description,
              englishLevel: test.englishLevel,
              pageOpenCount: test.pageOpenCount,
            })),
            totalCount: catalogData.totalCount,
            pageSize: catalogData.pageSize,
          },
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

  function resetFilters() {
    void setFilters({ search: '', englishLevel: null, sort: 'NEWEST', page: 1 })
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
        </div>
      </header>

      <LearningCatalogFilters
        resource='tests'
        filters={filters}
        isSearchPending={isSearchPending}
        levelOptions={levelOptions}
        sortOptions={sortOptions}
        onSearchSubmit={submitSearch}
        onEnglishLevelChange={changeEnglishLevel}
        onSortChange={changeSort}
      />

      <LearningCatalogResults
        resource='tests'
        query={catalogQuery}
        currentPage={currentPage}
        onRetry={() => void catalog.refetch()}
        onResetFilters={resetFilters}
        onGoToLastPage={(page) => void setFilters({ page })}
        onPageChange={(page) => void setFilters({ page })}
      />
    </main>
  )
}
