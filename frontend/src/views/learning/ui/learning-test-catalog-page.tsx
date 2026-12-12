'use client'

import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { useLearningTestCatalog } from '../api/queries/use-learning-test-catalog'
import { CATALOG_PAGING } from '../model/learning-catalog-search-params'
import { useLearningCatalogSearchParams } from '../model/use-learning-catalog-search-params'
import { LearningCatalog, toLearningCatalogQuery } from './learning-catalog'

export function LearningTestCatalogPage() {
  const [filters, setFilters] = useLearningCatalogSearchParams()
  const page = Math.max(CATALOG_PAGING.FIRST_PAGE, filters.page)
  const catalog = useLearningTestCatalog({ ...filters, page })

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
            <Link href={ROUTES.learningTestNew}>Create a test</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href={ROUTES.learningTopicNew}>Create a topic</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href={ROUTES.learningTopics}>Browse topics</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href={ROUTES.learningTestsMine}>My tests</Link>
          </Button>
        </div>
      </header>
      <LearningCatalog
        resource='tests'
        filters={filters}
        setFilters={setFilters}
        catalog={toLearningCatalogQuery(catalog, (test) => test.testId)}
      />
    </main>
  )
}
