'use client'

import { Input } from '@/shared/ui/core/input'
import { Textarea } from '@/shared/ui/core/textarea'
import { LearningSectionCard } from '@/entities/learning'

export function LearningMetadataFields({
  title,
  description,
  onTitleChange,
  onDescriptionChange,
}: {
  title: string
  description: string
  onTitleChange: (value: string) => void
  onDescriptionChange: (value: string) => void
}) {
  return (
    <LearningSectionCard
      header={<h2 className='text-lg font-semibold'>Test details</h2>}
      contentClassName='space-y-4 p-5'
    >
      <label className='block space-y-1.5 text-sm font-medium'>
        Title
        <Input
          value={title}
          onChange={(event) => onTitleChange(event.target.value)}
        />
      </label>
      <label className='block space-y-1.5 text-sm font-medium'>
        Description
        <Textarea
          value={description}
          onChange={(event) => onDescriptionChange(event.target.value)}
          rows={3}
        />
      </label>
    </LearningSectionCard>
  )
}
