'use client'

import Link from 'next/link'
import { Plus } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { CATALOG_PAGING, useLearningTopicCatalog } from '@/entities/learning'
import { useLearningCatalogSearchParams } from '@/features/learning/catalog-filters'
import {
  LearningCatalog,
  toLearningCatalogQuery,
} from '@/widgets/learning/catalog'
import { LearningListPage } from '@/widgets/learning/page-shell'

export function LearningTopicCatalogPage() {
  const [filters, setFilters] = useLearningCatalogSearchParams()
  const page = Math.max(CATALOG_PAGING.FIRST_PAGE, filters.page)
  const catalog = useLearningTopicCatalog({ ...filters, page })

  return (
    <LearningListPage
      title='Topics'
      description='Browse public topics and their learning materials and exercises.'
      actions={
        <>
          <Button asChild variant='outline'>
            <Link href={ROUTES.learningTopicsMine}>My topics</Link>
          </Button>
          <Button asChild>
            <Link href={ROUTES.learningTopicNew}>
              <Plus aria-hidden='true' />
              Create a topic
            </Link>
          </Button>
        </>
      }
    >
      <LearningCatalog
        resource='topics'
        filters={filters}
        setFilters={setFilters}
        catalog={toLearningCatalogQuery(catalog, (topic) => topic.topicId)}
      />
    </LearningListPage>
  )
}
