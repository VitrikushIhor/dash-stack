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
  LEARNING_PILL_TONE,
  LEARNING_TEST_VISIBILITY_LABEL,
  LearningLevelPill,
  LearningStatusPill,
  pluralizeCount,
  toLearningEnglishLevel,
} from '@/entities/learning'
import { type OwnedLibraryItem } from '../model/owned-library-types'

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
    <Card className='h-full gap-0 py-0 shadow-none'>
      <CardHeader className='flex-1 gap-2 p-5 pb-3'>
        <h2 className='text-lg font-semibold'>
          {item.title.trim() || untitledLabel}
        </h2>
        {item.description && (
          <p className='text-muted-foreground line-clamp-3 text-sm'>
            {item.description}
          </p>
        )}
      </CardHeader>
      <CardContent className='flex flex-wrap items-center gap-2 px-5 pb-4'>
        <LearningStatusPill tone={LEARNING_PILL_TONE.NEUTRAL}>
          {item.visibility === null
            ? 'Visibility unavailable'
            : LEARNING_TEST_VISIBILITY_LABEL[item.visibility]}
        </LearningStatusPill>
        {item.publishedAt ? (
          <LearningStatusPill tone={LEARNING_PILL_TONE.SUCCESS}>
            Published
          </LearningStatusPill>
        ) : (
          <LearningStatusPill tone={LEARNING_PILL_TONE.WARNING}>
            Draft
          </LearningStatusPill>
        )}
        {item.englishLevel && (
          <LearningLevelPill
            level={toLearningEnglishLevel(item.englishLevel)}
          />
        )}
        <span className='text-muted-foreground text-xs'>
          {pluralizeCount(item.pageOpenCount, 'view')}
        </span>
      </CardContent>
      <CardFooter className='border-t px-5 py-3 [.border-t]:pt-3'>
        <Button asChild variant='outline' size='sm'>
          <Link href={editHref}>{editLabel}</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}
