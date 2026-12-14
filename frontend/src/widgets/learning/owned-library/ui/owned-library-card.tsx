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
  LEARNING_TEST_VISIBILITY_LABEL,
  pluralizeCount,
} from '@/entities/learning'
import { type OwnedLibraryItem } from '../model/owned-library-types'

const BADGE_CLASS = 'bg-muted rounded-full px-2.5 py-1 text-xs font-medium'

export function OwnedLibraryCard({
  item,
  untitledLabel,
  editHref,
  editLabel,
}: {
  readonly item: OwnedLibraryItem
  readonly untitledLabel: string
  readonly editHref: string
  readonly editLabel: string
}) {
  return (
    <Card className='h-full gap-0 py-0'>
      <CardHeader className='gap-2 p-5'>
        <h2 className='text-lg font-semibold'>
          {item.title.trim() || untitledLabel}
        </h2>
        {item.description && (
          <p className='text-muted-foreground text-sm'>{item.description}</p>
        )}
      </CardHeader>
      <CardContent className='flex flex-wrap gap-2 px-5 pb-4'>
        <span className={BADGE_CLASS}>
          {item.visibility === null
            ? 'Visibility unavailable'
            : LEARNING_TEST_VISIBILITY_LABEL[item.visibility]}
        </span>
        <span className={BADGE_CLASS}>
          {item.publishedAt ? 'Published' : 'Draft'}
        </span>
        {item.englishLevel && (
          <span className={BADGE_CLASS}>{item.englishLevel}</span>
        )}
        <span className='text-muted-foreground px-1 py-1 text-xs'>
          {pluralizeCount(item.pageOpenCount, 'view')}
        </span>
      </CardContent>
      <CardFooter className='border-t p-4'>
        <Button asChild variant='outline'>
          <Link href={editHref}>{editLabel}</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}
