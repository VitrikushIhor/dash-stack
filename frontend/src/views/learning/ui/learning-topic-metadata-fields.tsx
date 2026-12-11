'use client'

import { Input } from '@/shared/ui/core/input'
import { Textarea } from '@/shared/ui/core/textarea'
import type { LearningTopicDraftContent } from '../model/learning-topic-content.schema'

const englishLevels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const

export function LearningTopicMetadataFields({
  title,
  description,
  englishLevel,
  onTitleChange,
  onDescriptionChange,
  onEnglishLevelChange,
}: {
  title: string
  description: string
  englishLevel: LearningTopicDraftContent['englishLevel']
  onTitleChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  onEnglishLevelChange: (
    value: LearningTopicDraftContent['englishLevel']
  ) => void
}) {
  return (
    <section className='space-y-4 rounded-xl border p-5'>
      <h2 className='text-xl font-semibold'>Topic details</h2>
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
      <label className='block space-y-1.5 text-sm font-medium'>
        <span>English level</span>
        <select
          className='border-input bg-background h-9 w-full rounded-md border px-3'
          value={englishLevel ?? 'unspecified'}
          onChange={(event) => {
            const value = event.target.value
            onEnglishLevelChange(
              englishLevels.find((level) => level === value) ?? null
            )
          }}
        >
          <option value='unspecified'>Not specified</option>
          <option value='A1'>A1</option>
          <option value='A2'>A2</option>
          <option value='B1'>B1</option>
          <option value='B2'>B2</option>
          <option value='C1'>C1</option>
          <option value='C2'>C2</option>
        </select>
      </label>
    </section>
  )
}
