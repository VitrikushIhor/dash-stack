'use client'

import { Input } from '@/shared/ui/core/input'
import { Textarea } from '@/shared/ui/core/textarea'
import {
  LEARNING_ENGLISH_LEVELS,
  LearningSectionCard,
  type LearningTopicDraftContent,
} from '@/entities/learning'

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
    <LearningSectionCard
      header={<h2 className='text-lg font-semibold'>Topic details</h2>}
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
      <label className='block space-y-1.5 text-sm font-medium'>
        <span>English level</span>
        <select
          className='border-input dark:bg-input/30 h-9 w-full rounded-md border bg-transparent px-3'
          value={englishLevel ?? 'unspecified'}
          onChange={(event) => {
            const value = event.target.value
            onEnglishLevelChange(
              LEARNING_ENGLISH_LEVELS.find((level) => level === value) ?? null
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
    </LearningSectionCard>
  )
}
