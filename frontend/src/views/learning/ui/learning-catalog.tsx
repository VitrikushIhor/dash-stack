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
import {
  CATALOG_LEVEL_FILTERS,
  CATALOG_NO_LEVEL,
  CATALOG_PAGING,
  CATALOG_SORT,
  CATALOG_SORTS,
  type LearningCatalogEnglishLevel,
  type LearningCatalogFilters,
  type LearningCatalogSort,
} from '../model/learning-catalog-search-params'
import { LEARNING_ENGLISH_LEVELS } from '../model/learning-english-level'
import { LearningCatalogSkeleton } from './skeletons/learning-catalog-skeleton'

const CATALOG_RESOURCE = {
  tests: {
    singular: 'test',
    label: 'Test',
    href: ROUTES.learningTest,
  },
  topics: {
    singular: 'topic',
    label: 'Topic',
    href: ROUTES.learningTopic,
  },
} as const

type LearningCatalogResource = keyof typeof CATALOG_RESOURCE

const ALL_LEVELS = 'ALL'
const NO_LEVEL_LABEL = 'No level'

const SORT_LABEL = {
  NEWEST: 'Newest',
  MOST_VIEWED: 'Most viewed',
  TITLE: 'Title',
} as const satisfies Record<LearningCatalogSort, string>

type LearningCatalogItem = {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly englishLevel: string | null
  readonly pageOpenCount: number
}

type LearningCatalogQuery = {
  readonly isPending: boolean
  readonly isError: boolean
  readonly error: Error | null
  readonly refetch: () => unknown
  readonly data:
    | {
        readonly items: readonly LearningCatalogItem[]
        readonly totalCount: number
        readonly pageSize: number
      }
    | undefined
}

type SetFilters = (update: Partial<LearningCatalogFilters>) => Promise<unknown>

type CatalogProps = {
  readonly resource: LearningCatalogResource
  readonly setFilters: SetFilters
}

function parseEnglishLevel(
  value: string
): LearningCatalogEnglishLevel | undefined {
  return CATALOG_LEVEL_FILTERS.find((level) => level === value)
}

function parseSort(value: string): LearningCatalogSort | undefined {
  return CATALOG_SORTS.find((sort) => sort === value)
}

function pluralize(count: number, singular: string): string {
  return `${count.toLocaleString()} ${count === 1 ? singular : `${singular}s`}`
}

function CatalogFilters({
  resource,
  filters,
  setFilters,
}: CatalogProps & { readonly filters: LearningCatalogFilters }) {
  const { singular, label } = CATALOG_RESOURCE[resource]
  const [isSearchPending, setIsSearchPending] = useState(false)

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const search = new FormData(event.currentTarget).get('search')
    if (typeof search !== 'string') return
    setIsSearchPending(true)
    void setFilters({ search, page: CATALOG_PAGING.FIRST_PAGE }).finally(() =>
      setIsSearchPending(false)
    )
  }

  function changeEnglishLevel(value: string) {
    if (value === ALL_LEVELS) {
      void setFilters({ englishLevel: null, page: CATALOG_PAGING.FIRST_PAGE })
      return
    }
    const englishLevel = parseEnglishLevel(value)
    if (englishLevel === undefined) return
    void setFilters({ englishLevel, page: CATALOG_PAGING.FIRST_PAGE })
  }

  function changeSort(value: string) {
    const sort = parseSort(value)
    if (sort === undefined) return
    void setFilters({ sort, page: CATALOG_PAGING.FIRST_PAGE })
  }

  return (
    <section aria-label={`${label} catalog filters`} className='space-y-4'>
      <form
        key={filters.search}
        className='flex flex-col gap-2 sm:flex-row'
        onSubmit={submitSearch}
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
            value={filters.englishLevel ?? ALL_LEVELS}
            onValueChange={changeEnglishLevel}
          >
            <SelectTrigger
              id={`learning-${singular}-level`}
              aria-label='English level'
              className='w-full'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_LEVELS}>All levels</SelectItem>
              <SelectItem value={CATALOG_NO_LEVEL}>{NO_LEVEL_LABEL}</SelectItem>
              {LEARNING_ENGLISH_LEVELS.map((level) => (
                <SelectItem key={level} value={level}>
                  {level}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className='space-y-2'>
          <Label htmlFor={`learning-${singular}-sort`}>Sort {resource}</Label>
          <Select value={filters.sort} onValueChange={changeSort}>
            <SelectTrigger
              id={`learning-${singular}-sort`}
              aria-label={`Sort ${resource}`}
              className='w-full'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATALOG_SORTS.map((sort) => (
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

function CatalogCard({
  resource,
  item,
}: {
  readonly resource: LearningCatalogResource
  readonly item: LearningCatalogItem
}) {
  const { singular, href: hrefOf } = CATALOG_RESOURCE[resource]
  const href = hrefOf(item.id)
  return (
    <Card className='h-full gap-0 py-0'>
      <CardHeader className='gap-2 p-5'>
        <h2 className='text-lg font-semibold'>
          <Link className='hover:underline' href={href}>
            {item.title}
          </Link>
        </h2>
        {item.description && (
          <p className='text-muted-foreground text-sm'>{item.description}</p>
        )}
      </CardHeader>
      <CardContent className='flex flex-wrap gap-2 px-5 pb-4'>
        <span className='bg-muted rounded-full px-2.5 py-1 text-xs font-medium'>
          {item.englishLevel ?? NO_LEVEL_LABEL}
        </span>
        <span className='text-muted-foreground px-1 py-1 text-xs'>
          {pluralize(item.pageOpenCount, 'view')}
        </span>
      </CardContent>
      <CardFooter className='border-t px-5 py-3'>
        <Button asChild variant='outline' size='sm'>
          <Link href={href}>Open {singular}</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}

// An empty page with a non-zero total means the catalog shrank after the page
// was opened, so the learner is offered the last page instead of a reset.
function EmptyCatalog({
  resource,
  totalCount,
  pageCount,
  setFilters,
}: CatalogProps & {
  readonly totalCount: number
  readonly pageCount: number
}) {
  if (totalCount > 0) {
    return (
      <EmptyState
        title={`No ${resource} on this page`}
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
      title={`No ${resource} found`}
      description='Try another search or clear the selected filters.'
      action={
        <Button
          variant='outline'
          onClick={() =>
            void setFilters({
              search: '',
              englishLevel: null,
              sort: CATALOG_SORT.NEWEST,
              page: CATALOG_PAGING.FIRST_PAGE,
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
  resource,
  currentPage,
  pageCount,
  setFilters,
}: CatalogProps & {
  readonly currentPage: number
  readonly pageCount: number
}) {
  return (
    <nav
      aria-label={`${CATALOG_RESOURCE[resource].label} catalog pages`}
      className='flex items-center justify-between gap-4'
    >
      <Button
        variant='outline'
        disabled={currentPage <= CATALOG_PAGING.FIRST_PAGE}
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
  resource,
  catalog,
  currentPage,
  setFilters,
}: CatalogProps & {
  readonly catalog: LearningCatalogQuery
  readonly currentPage: number
}) {
  if (catalog.isPending) return <LearningCatalogSkeleton resource={resource} />
  if (catalog.isError || !catalog.data) {
    return (
      <WidgetErrorState
        title={`Could not load ${resource}`}
        description={catalog.error?.message ?? `Could not load ${resource}.`}
        onRetry={() => void catalog.refetch()}
      />
    )
  }
  const { items, totalCount, pageSize } = catalog.data
  const pageCount = Math.max(
    CATALOG_PAGING.FIRST_PAGE,
    Math.ceil(totalCount / pageSize)
  )
  if (items.length === 0) {
    return (
      <EmptyCatalog
        resource={resource}
        totalCount={totalCount}
        pageCount={pageCount}
        setFilters={setFilters}
      />
    )
  }
  return (
    <>
      <p className='text-muted-foreground text-sm' aria-live='polite'>
        {pluralize(totalCount, CATALOG_RESOURCE[resource].singular)}
      </p>
      <ul className='grid gap-4 md:grid-cols-2'>
        {items.map((item) => (
          <li key={item.id}>
            <CatalogCard resource={resource} item={item} />
          </li>
        ))}
      </ul>
      <CatalogPagination
        resource={resource}
        currentPage={currentPage}
        pageCount={pageCount}
        setFilters={setFilters}
      />
    </>
  )
}

export function LearningCatalog({
  resource,
  filters,
  setFilters,
  catalog,
}: CatalogProps & {
  readonly filters: LearningCatalogFilters
  readonly catalog: LearningCatalogQuery
}) {
  return (
    <>
      <CatalogFilters
        resource={resource}
        filters={filters}
        setFilters={setFilters}
      />
      <CatalogResults
        resource={resource}
        catalog={catalog}
        currentPage={Math.max(CATALOG_PAGING.FIRST_PAGE, filters.page)}
        setFilters={setFilters}
      />
    </>
  )
}

type ResourceCatalogQuery<Item> = Omit<LearningCatalogQuery, 'data'> & {
  readonly data:
    | {
        readonly items: readonly Item[]
        readonly totalCount: number
        readonly pageSize: number
      }
    | undefined
}

export function toLearningCatalogQuery<
  Item extends Omit<LearningCatalogItem, 'id'>,
>(
  query: ResourceCatalogQuery<Item>,
  idOf: (item: Item) => string
): LearningCatalogQuery {
  const { data } = query
  return {
    isPending: query.isPending,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    data: data && {
      totalCount: data.totalCount,
      pageSize: data.pageSize,
      items: data.items.map((item) => ({
        id: idOf(item),
        title: item.title,
        description: item.description,
        englishLevel: item.englishLevel,
        pageOpenCount: item.pageOpenCount,
      })),
    },
  }
}
