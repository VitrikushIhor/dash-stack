'use client'

import Link from 'next/link'
import { Button } from '@/shared/ui/core/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/shared/ui/core/card'
import { pluralizeCount } from '@/entities/learning'
import {
  CATALOG_RESOURCE,
  type LearningCatalogResource,
  NO_LEVEL_LABEL,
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
          {pluralizeCount(item.pageOpenCount, 'view')}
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
