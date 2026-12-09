'use client'

import { type FormEvent, useState } from 'react'
import { useLearningTopicCatalog } from '../api/queries/use-learning-topic-catalog'
import {
  type LearningTopicCatalogEnglishLevel,
  type LearningTopicCatalogSort,
  learningTopicCatalogEnglishLevels,
  learningTopicCatalogSorts,
} from '../model/learning-topic-catalog-search-params'
import { useLearningTopicCatalogSearchParams } from '../model/use-learning-topic-catalog-search-params'
import {
  LearningCatalogFilters,
  type LearningCatalogOption,
  type LearningCatalogQuery,
  LearningCatalogResults,
} from './learning-catalog-shared'

const levelOptions = learningTopicCatalogEnglishLevels.map((level) => ({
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
): LearningTopicCatalogEnglishLevel | undefined {
  return learningTopicCatalogEnglishLevels.find((level) => level === value)
}

function parseSort(value: string): LearningTopicCatalogSort | undefined {
  return learningTopicCatalogSorts.find((sort) => sort === value)
}

export function LearningTopicCatalogPage() {
  const [filters, setFilters] = useLearningTopicCatalogSearchParams()
  const currentPage = Math.max(1, filters.page)
  const catalog = useLearningTopicCatalog({ ...filters, page: currentPage })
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
            items: catalogData.items.map((topic) => ({
              id: topic.topicId,
              title: topic.title,
              description: topic.description,
              englishLevel: topic.englishLevel,
              pageOpenCount: topic.pageOpenCount,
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
        <h1 className='text-3xl font-semibold'>Topics</h1>
        <p className='text-muted-foreground max-w-2xl'>
          Browse public topics and their learning materials and exercises.
        </p>
      </header>

      <LearningCatalogFilters
        resource='topics'
        filters={filters}
        isSearchPending={isSearchPending}
        levelOptions={levelOptions}
        sortOptions={sortOptions}
        onSearchSubmit={submitSearch}
        onEnglishLevelChange={changeEnglishLevel}
        onSortChange={changeSort}
      />

      <LearningCatalogResults
        resource='topics'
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
