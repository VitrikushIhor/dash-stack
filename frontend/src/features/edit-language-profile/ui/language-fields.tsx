'use client'

import { useState } from 'react'
import { type Control } from 'react-hook-form'
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/shared/ui/core/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import {
  CEFR_LEVELS,
  CEFR_LEVEL_LABELS,
  type LanguageOption,
} from '@/entities/language-profile'
import { LANGUAGE_PROFILE_LIMITS } from '../model/language-profile-limits'
import type {
  LanguageProfileFormInput,
  LanguageProfileFormValues,
} from '../model/language-profile.schema'
import { LanguageCombobox } from './language-combobox'

const LABELS = {
  native: `Native languages, up to ${LANGUAGE_PROFILE_LIMITS.nativeLanguages}`,
  learning: 'I am learning',
  level: 'My level',
} as const

type LanguageFieldsProps = {
  control: Control<LanguageProfileFormInput, unknown, LanguageProfileFormValues>
  languages: readonly LanguageOption[]
  isReadOnly: boolean
}

export function LanguageFields({
  control,
  languages,
  isReadOnly,
}: LanguageFieldsProps) {
  const [isLevelOpen, setIsLevelOpen] = useState(false)

  return (
    <div className='grid items-start gap-4 sm:grid-cols-2'>
      <FormField
        control={control}
        name='nativeLanguages'
        // The learned language must not be a native one, so check it again too.
        rules={{ deps: 'learningLanguage' }}
        render={({ field }) => (
          <FormItem>
            <FormLabel>{LABELS.native}</FormLabel>
            <FormControl>
              <LanguageCombobox
                {...field}
                label={LABELS.native}
                placeholder='Choose languages'
                languages={languages}
                isReadOnly={isReadOnly}
                maxCount={LANGUAGE_PROFILE_LIMITS.nativeLanguages}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name='learningLanguage'
        render={({ field: { value, onChange, ...field } }) => (
          <FormItem>
            <FormLabel>{LABELS.learning}</FormLabel>
            <FormControl>
              <LanguageCombobox
                {...field}
                label={LABELS.learning}
                placeholder='Choose a language'
                languages={languages}
                isReadOnly={isReadOnly}
                value={value ? [value] : []}
                onChange={([language]) => onChange(language)}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name='learningLevel'
        render={({ field: { ref, value, onChange } }) => (
          <FormItem className='sm:col-span-2'>
            <FormLabel>{LABELS.level}</FormLabel>
            <Select
              open={isLevelOpen && !isReadOnly}
              onOpenChange={(open) => setIsLevelOpen(open && !isReadOnly)}
              value={value ?? ''}
              // A closed list also changes when the person types a letter.
              onValueChange={(level) => {
                if (!isReadOnly) onChange(level)
              }}
            >
              <FormControl>
                <SelectTrigger
                  ref={ref}
                  aria-readonly={isReadOnly}
                  className='w-full'
                >
                  <SelectValue placeholder='Choose your level' />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {CEFR_LEVELS.map((level) => (
                  <SelectItem key={level} value={level}>
                    {CEFR_LEVEL_LABELS[level]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  )
}
