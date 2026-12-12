'use client'

import { useLearningTopicCatalog } from '../api/queries/use-learning-topic-catalog'
import { CATALOG_PAGING } from '../model/learning-catalog-search-params'
import { useLearningCatalogSearchParams } from '../model/use-learning-catalog-search-params'
import { LearningCatalog, toLearningCatalogQuery } from './learning-catalog'

export function LearningTopicCatalogPage() {
  const [filters, setFilters] = useLearningCatalogSearchParams()
  const page = Math.max(CATALOG_PAGING.FIRST_PAGE, filters.page)
  const catalog = useLearningTopicCatalog({ ...filters, page })

  return (
    <main className='mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-6'>
      <header className='space-y-2'>
        <p className='text-muted-foreground text-sm'>Learning</p>
        <h1 className='text-3xl font-semibold'>Topics</h1>
        <p className='text-muted-foreground max-w-2xl'>
          Browse public topics and their learning materials and exercises.
        </p>
      </header>
      <LearningCatalog
        resource='topics'
        filters={filters}
        setFilters={setFilters}
        catalog={toLearningCatalogQuery(catalog, (topic) => topic.topicId)}
      />
    </main>
  )
}
