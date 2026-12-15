'use client'

import Link from 'next/link'
import { Button } from '@/shared/ui/core/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/shared/ui/core/card'
import {
  LearningLevelPill,
  pluralizeCount,
  toLearningEnglishLevel,
} from '@/entities/learning'
import {
  CATALOG_RESOURCE,
  type LearningCatalogResource,
} from '../model/catalog-resource'
import { type LearningCatalogItem } from '../model/learning-catalog-query'

export function CatalogCard({
  resource,
  item,
}: {
  readonly resource: LearningCatalogResource
  readonly item: LearningCatalogItem
}) {
  const { singular, href: hrefOf } = CATALOG_RESOURCE[resource]
  const href = hrefOf(item.id)
  return (
    <Card className='h-full gap-0 py-0 shadow-none'>
      <CardHeader className='flex-1 gap-2 p-5 pb-3'>
        <h2 className='text-lg font-semibold'>
          <Link className='hover:underline' href={href}>
            {item.title}
          </Link>
        </h2>
        {item.description && (
          <p className='text-muted-foreground line-clamp-3 text-sm'>
            {item.description}
          </p>
        )}
      </CardHeader>
      <CardContent className='flex items-center gap-2 px-5 pb-4'>
        <LearningLevelPill level={toLearningEnglishLevel(item.englishLevel)} />
        <span className='text-muted-foreground text-xs'>
          {pluralizeCount(item.pageOpenCount, 'view')}
        </span>
      </CardContent>
      <CardFooter className='border-t px-5 py-3 [.border-t]:pt-3'>
        <Button asChild variant='outline' size='sm'>
          <Link href={href}>Open {singular}</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}
