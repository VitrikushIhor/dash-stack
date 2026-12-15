'use client'

import Link from 'next/link'
import { Plus } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { CATALOG_PAGING, useLearningTestCatalog } from '@/entities/learning'
import { useLearningCatalogSearchParams } from '@/features/learning/catalog-filters'
import {
  LearningCatalog,
  toLearningCatalogQuery,
} from '@/widgets/learning/catalog'
import { LearningListPage } from '@/widgets/learning/page-shell'

export function LearningTestCatalogPage() {
  const [filters, setFilters] = useLearningCatalogSearchParams()
  const page = Math.max(CATALOG_PAGING.FIRST_PAGE, filters.page)
  const catalog = useLearningTestCatalog({ ...filters, page })

  return (
    <LearningListPage
      title='Tests'
      description='Browse public tests, create your own, or explore tests in a topic.'
      actions={
        <>
          <Button asChild variant='outline'>
            <Link href={ROUTES.learningTopics}>Browse topics</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href={ROUTES.learningTestsMine}>My tests</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href={ROUTES.learningTopicNew}>Create a topic</Link>
          </Button>
          <Button asChild>
            <Link href={ROUTES.learningTestNew}>
              <Plus aria-hidden='true' />
              Create a test
            </Link>
          </Button>
        </>
      }
    >
      <LearningCatalog
        resource='tests'
        filters={filters}
        setFilters={setFilters}
        catalog={toLearningCatalogQuery(catalog, (test) => test.testId)}
      />
    </LearningListPage>
  )
}
