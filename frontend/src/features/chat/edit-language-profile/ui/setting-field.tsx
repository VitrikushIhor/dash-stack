'use client'

import { type Control } from 'react-hook-form'
import { Checkbox } from '@/shared/ui/core/checkbox'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/shared/ui/core/form'
import type {
  LanguageProfileFormInput,
  LanguageProfileFormValues,
} from '../model/language-profile.schema'

type SettingFieldProps = {
  control: Control<LanguageProfileFormInput, unknown, LanguageProfileFormValues>
  name: 'isDiscoverable' | 'showsPresence'
  label: string
  description: string
  isReadOnly: boolean
}

export function SettingField({
  control,
  name,
  label,
  description,
  isReadOnly,
}: SettingFieldProps) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field: { value, onChange, ...field } }) => (
        <FormItem className='flex min-h-11 items-start gap-3'>
          <FormControl>
            <Checkbox
              {...field}
              checked={value}
              aria-readonly={isReadOnly}
              onCheckedChange={(checked) => {
                if (!isReadOnly) onChange(checked === true)
              }}
              className='mt-0.5 size-5'
            />
          </FormControl>
          <div className='grid gap-1'>
            <FormLabel className='leading-5'>{label}</FormLabel>
            <FormDescription>{description}</FormDescription>
            <FormMessage />
          </div>
        </FormItem>
      )}
    />
  )
}
