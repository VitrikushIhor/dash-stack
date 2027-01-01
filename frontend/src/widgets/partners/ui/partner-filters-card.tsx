'use client'

import { useId } from 'react'
import { cn } from '@/shared/lib/utils'
import { Card } from '@/shared/ui/core/card'
import { Label } from '@/shared/ui/core/label'
import {
  CEFR_LEVELS,
  CEFR_LEVEL_LABELS,
  INTERESTS,
  LanguageCombobox,
  type LanguageOption,
  getInterestLabel,
} from '@/entities/language-profile'
import { type PartnerFilters, SPEAKERS } from '@/entities/partner'
import { OptionalSelect } from './optional-select'

const SPEAKER_OPTIONS = [
  { value: SPEAKERS.NATIVE, label: 'Native speakers' },
  { value: SPEAKERS.ALL, label: 'All' },
] as const

const LEVEL_OPTIONS = CEFR_LEVELS.map((value) => ({
  value,
  label: CEFR_LEVEL_LABELS[value],
}))

const INTEREST_OPTIONS = INTERESTS.map((value) => ({
  value,
  label: getInterestLabel(value),
}))

const FIELD_CLASS_NAME = 'flex min-w-0 flex-col gap-1.5'

type PartnerFiltersCardProps = {
  filters: PartnerFilters
  languages: readonly LanguageOption[]
  onChange: (filters: Partial<PartnerFilters>) => void
}

export function PartnerFiltersCard({
  filters,
  languages,
  onChange,
}: PartnerFiltersCardProps) {
  const id = useId()

  return (
    <Card
      role='region'
      aria-label='Filters'
      className='grid grid-cols-2 items-end gap-4 p-4 shadow-xs lg:grid-cols-[1fr_repeat(3,11.25rem)]'
    >
      <div className={cn(FIELD_CLASS_NAME, 'col-span-2 lg:col-span-1')}>
        <span
          id={`${id}-speakers`}
          className='text-sm leading-none font-medium'
        >
          Show
        </span>
        {/* Chromium does not stretch the children of a flex fieldset, so the track is inside. */}
        <fieldset aria-labelledby={`${id}-speakers`}>
          <div className='bg-muted text-muted-foreground flex h-9 w-fit rounded-lg p-[3px]'>
            {SPEAKER_OPTIONS.map(({ value, label }) => (
              <button
                key={value}
                type='button'
                aria-pressed={filters.speakers === value}
                onClick={() => onChange({ speakers: value })}
                className='focus-visible:ring-ring aria-pressed:bg-background aria-pressed:text-foreground cursor-pointer rounded-md px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2 aria-pressed:shadow-sm'
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div className={FIELD_CLASS_NAME}>
        <Label htmlFor={`${id}-language`}>Language</Label>
        <LanguageCombobox
          id={`${id}-language`}
          label='Language'
          placeholder='Choose a language'
          languages={languages}
          value={[filters.language]}
          onChange={([language]) => onChange({ language })}
        />
      </div>
      <div className={FIELD_CLASS_NAME}>
        <Label htmlFor={`${id}-level`}>Their level</Label>
        <OptionalSelect
          id={`${id}-level`}
          emptyLabel='Any level'
          options={LEVEL_OPTIONS}
          value={filters.level}
          disabled={filters.speakers === SPEAKERS.NATIVE}
          onChange={(level) => onChange({ level })}
        />
      </div>
      <div className={cn(FIELD_CLASS_NAME, 'col-span-2 lg:col-span-1')}>
        <Label htmlFor={`${id}-interest`}>Interest</Label>
        <OptionalSelect
          id={`${id}-interest`}
          emptyLabel='Any interest'
          options={INTEREST_OPTIONS}
          value={filters.interest}
          onChange={(interest) => onChange({ interest })}
        />
      </div>
    </Card>
  )
}
