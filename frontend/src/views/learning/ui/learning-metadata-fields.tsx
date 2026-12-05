'use client'

import { Input } from '@/shared/ui/core/input'
import { Textarea } from '@/shared/ui/core/textarea'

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
    <section className='space-y-4 rounded-xl border p-5'>
      <h2 className='text-xl font-semibold'>Test details</h2>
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
    </section>
  )
}
