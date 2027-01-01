'use client'

import { type ComponentProps } from 'react'
import { type Interest } from '@/shared/api/social-api'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/core/button'
import { INTERESTS, getInterestLabel } from '@/entities/language-profile'

type InterestPickerProps = Omit<ComponentProps<'fieldset'>, 'onChange'> & {
  label: string
  value: readonly Interest[]
  isFull: boolean
  onChange: (value: Interest[]) => void
}

export function InterestPicker({
  label,
  value,
  isFull,
  onChange,
  className,
  ...props
}: InterestPickerProps) {
  const toggle = (interest: Interest) =>
    onChange(
      value.includes(interest)
        ? value.filter((chosen) => chosen !== interest)
        : [...value, interest]
    )

  return (
    <fieldset
      // Focus comes here on an error, because the first interest can be disabled.
      tabIndex={-1}
      className={cn('min-w-0 outline-none', className)}
      {...props}
    >
      <legend className='mb-2 text-sm leading-none font-medium'>{label}</legend>
      <div className='flex flex-wrap gap-2'>
        {INTERESTS.map((interest) => {
          const isChosen = value.includes(interest)

          return (
            <Button
              key={interest}
              type='button'
              variant='outline'
              aria-pressed={isChosen}
              disabled={isFull && !isChosen}
              onClick={() => toggle(interest)}
              className={cn(
                'bg-card h-10 rounded-full px-3.5 shadow-none',
                isChosen &&
                  'border-primary bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary dark:border-primary dark:bg-primary/10 dark:hover:bg-primary/15'
              )}
            >
              {getInterestLabel(interest)}
            </Button>
          )
        })}
      </div>
    </fieldset>
  )
}
