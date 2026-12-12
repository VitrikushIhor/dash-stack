'use client'

import { type FormEvent, useState } from 'react'
import Link from 'next/link'
import { ROUTES } from '@/shared/config'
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
import { useLearningTopicCatalog } from '../api/queries/use-learning-topic-catalog'
import type { LearningTopicCatalogPage as CatalogPage } from '../api/topic-catalog-api'
import { LEARNING_ENGLISH_LEVELS } from '../model/learning-english-level'
import {
  type LearningTopicCatalogEnglishLevel,
  type LearningTopicCatalogFilters,
  type LearningTopicCatalogSort,
  TOPIC_CATALOG_LEVEL_FILTERS,
  TOPIC_CATALOG_NO_LEVEL,
  TOPIC_CATALOG_PAGING,
  TOPIC_CATALOG_SORT,
  TOPIC_CATALOG_SORTS,
} from '../model/learning-topic-catalog-search-params'
import { useLearningTopicCatalogSearchParams } from '../model/use-learning-topic-catalog-search-params'
import { LearningTopicCatalogSkeleton } from './skeletons/learning-topic-catalog-skeleton'

const ALL_LEVELS = 'ALL'
const NO_LEVEL_LABEL = 'No level'

const SORT_LABEL = {
  NEWEST: 'Newest',
  MOST_VIEWED: 'Most viewed',
  TITLE: 'Title',
} as const satisfies Record<LearningTopicCatalogSort, string>

type SetFilters = (
  update: Partial<LearningTopicCatalogFilters>
) => Promise<unknown>

type CatalogTopic = CatalogPage['items'][number]

function parseEnglishLevel(
  value: string
): LearningTopicCatalogEnglishLevel | undefined {
  return TOPIC_CATALOG_LEVEL_FILTERS.find((level) => level === value)
}

function parseSort(value: string): LearningTopicCatalogSort | undefined {
  return TOPIC_CATALOG_SORTS.find((sort) => sort === value)
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${count.toLocaleString()} ${count === 1 ? singular : plural}`
}

function CatalogFilters({
  filters,
  setFilters,
}: {
  readonly filters: LearningTopicCatalogFilters
  readonly setFilters: SetFilters
}) {
  const [isSearchPending, setIsSearchPending] = useState(false)

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const search = new FormData(event.currentTarget).get('search')
    if (typeof search !== 'string') return
    setIsSearchPending(true)
    void setFilters({ search, page: TOPIC_CATALOG_PAGING.FIRST_PAGE }).finally(
      () => setIsSearchPending(false)
    )
  }

  function changeEnglishLevel(value: string) {
    if (value === ALL_LEVELS) {
      void setFilters({
        englishLevel: null,
        page: TOPIC_CATALOG_PAGING.FIRST_PAGE,
      })
      return
    }
    const englishLevel = parseEnglishLevel(value)
    if (englishLevel === undefined) return
    void setFilters({ englishLevel, page: TOPIC_CATALOG_PAGING.FIRST_PAGE })
  }

  function changeSort(value: string) {
    const sort = parseSort(value)
    if (sort === undefined) return
    void setFilters({ sort, page: TOPIC_CATALOG_PAGING.FIRST_PAGE })
  }

  return (
    <section aria-label='Topic catalog filters' className='space-y-4'>
      <form
        key={filters.search}
        className='flex flex-col gap-2 sm:flex-row'
        onSubmit={submitSearch}
      >
        <Input
          name='search'
          type='search'
          aria-label='Search topics'
          defaultValue={filters.search}
          placeholder='Search topic titles and descriptions'
          className='sm:max-w-xl'
        />
        <Button type='submit' disabled={isSearchPending}>
          Search
        </Button>
      </form>

      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='space-y-2'>
          <Label htmlFor='learning-topic-level'>English level</Label>
          <Select
            value={filters.englishLevel ?? ALL_LEVELS}
            onValueChange={changeEnglishLevel}
          >
            <SelectTrigger
              id='learning-topic-level'
              aria-label='English level'
              className='w-full'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_LEVELS}>All levels</SelectItem>
              <SelectItem value={TOPIC_CATALOG_NO_LEVEL}>
                {NO_LEVEL_LABEL}
              </SelectItem>
              {LEARNING_ENGLISH_LEVELS.map((level) => (
                <SelectItem key={level} value={level}>
                  {level}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className='space-y-2'>
          <Label htmlFor='learning-topic-sort'>Sort topics</Label>
          <Select value={filters.sort} onValueChange={changeSort}>
            <SelectTrigger
              id='learning-topic-sort'
              aria-label='Sort topics'
              className='w-full'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TOPIC_CATALOG_SORTS.map((sort) => (
                <SelectItem key={sort} value={sort}>
                  {SORT_LABEL[sort]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </section>
  )
}

function TopicCard({ topic }: { readonly topic: CatalogTopic }) {
  const href = ROUTES.learningTopic(topic.topicId)
  return (
    <Card className='h-full gap-0 py-0'>
      <CardHeader className='gap-2 p-5'>
        <h2 className='text-lg font-semibold'>
          <Link className='hover:underline' href={href}>
            {topic.title}
          </Link>
        </h2>
        {topic.description && (
          <p className='text-muted-foreground text-sm'>{topic.description}</p>
        )}
      </CardHeader>
      <CardContent className='flex flex-wrap gap-2 px-5 pb-4'>
        <span className='bg-muted rounded-full px-2.5 py-1 text-xs font-medium'>
          {topic.englishLevel ?? NO_LEVEL_LABEL}
        </span>
        <span className='text-muted-foreground px-1 py-1 text-xs'>
          {pluralize(topic.pageOpenCount, 'view', 'views')}
        </span>
      </CardContent>
      <CardFooter className='border-t px-5 py-3'>
        <Button asChild variant='outline' size='sm'>
          <Link href={href}>Open topic</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}

// An empty page with a non-zero total means the catalog shrank after the page
// was opened, so the learner is offered the last page instead of a reset.
function EmptyCatalog({
  totalCount,
  pageCount,
  setFilters,
}: {
  readonly totalCount: number
  readonly pageCount: number
  readonly setFilters: SetFilters
}) {
  if (totalCount > 0) {
    return (
      <EmptyState
        title='No topics on this page'
        description='The catalog changed after this page was opened.'
        action={
          <Button
            variant='outline'
            onClick={() => void setFilters({ page: pageCount })}
          >
            Go to last page
          </Button>
        }
      />
    )
  }
  return (
    <EmptyState
      title='No topics found'
      description='Try another search or clear the selected filters.'
      action={
        <Button
          variant='outline'
          onClick={() =>
            void setFilters({
              search: '',
              englishLevel: null,
              sort: TOPIC_CATALOG_SORT.NEWEST,
              page: TOPIC_CATALOG_PAGING.FIRST_PAGE,
            })
          }
        >
          Clear filters
        </Button>
      }
    />
  )
}

function CatalogPagination({
  currentPage,
  pageCount,
  setFilters,
}: {
  readonly currentPage: number
  readonly pageCount: number
  readonly setFilters: SetFilters
}) {
  return (
    <nav
      aria-label='Topic catalog pages'
      className='flex items-center justify-between gap-4'
    >
      <Button
        variant='outline'
        disabled={currentPage <= TOPIC_CATALOG_PAGING.FIRST_PAGE}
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
  )
}

function CatalogResults({
  catalog,
  currentPage,
  setFilters,
}: {
  readonly catalog: ReturnType<typeof useLearningTopicCatalog>
  readonly currentPage: number
  readonly setFilters: SetFilters
}) {
  if (catalog.isPending) return <LearningTopicCatalogSkeleton />
  if (catalog.isError) {
    return (
      <WidgetErrorState
        title='Could not load topics'
        description={catalog.error.message}
        onRetry={() => void catalog.refetch()}
      />
    )
  }
  const { items, totalCount, pageSize } = catalog.data
  const pageCount = Math.max(
    TOPIC_CATALOG_PAGING.FIRST_PAGE,
    Math.ceil(totalCount / pageSize)
  )
  if (items.length === 0) {
    return (
      <EmptyCatalog
        totalCount={totalCount}
        pageCount={pageCount}
        setFilters={setFilters}
      />
    )
  }
  return (
    <>
      <p className='text-muted-foreground text-sm' aria-live='polite'>
        {pluralize(totalCount, 'topic', 'topics')}
      </p>
      <ul className='grid gap-4 md:grid-cols-2'>
        {items.map((topic) => (
          <li key={topic.topicId}>
            <TopicCard topic={topic} />
          </li>
        ))}
      </ul>
      <CatalogPagination
        currentPage={currentPage}
        pageCount={pageCount}
        setFilters={setFilters}
      />
    </>
  )
}

export function LearningTopicCatalogPage() {
  const [filters, setFilters] = useLearningTopicCatalogSearchParams()
  const currentPage = Math.max(TOPIC_CATALOG_PAGING.FIRST_PAGE, filters.page)
  const catalog = useLearningTopicCatalog({ ...filters, page: currentPage })

  return (
    <main className='mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-6'>
      <header className='space-y-2'>
        <p className='text-muted-foreground text-sm'>Learning</p>
        <h1 className='text-3xl font-semibold'>Topics</h1>
        <p className='text-muted-foreground max-w-2xl'>
          Browse public topics and their learning materials and exercises.
        </p>
      </header>
      <CatalogFilters filters={filters} setFilters={setFilters} />
      <CatalogResults
        catalog={catalog}
        currentPage={currentPage}
        setFilters={setFilters}
      />
    </main>
  )
}
