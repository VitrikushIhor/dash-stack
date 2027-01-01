'use client'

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
}

export function LanguageFields({ control, languages }: LanguageFieldsProps) {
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
            <Select value={value ?? ''} onValueChange={onChange}>
              <FormControl>
                <SelectTrigger ref={ref} className='w-full'>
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
