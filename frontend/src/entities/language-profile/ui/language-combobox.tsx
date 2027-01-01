'use client'

import { type ComponentProps, useState } from 'react'
import { ChevronDownIcon } from 'lucide-react'
import { type Language } from '@/shared/api/social-api'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/core/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/ui/core/popover'
import { getLanguageName } from '../model/language-name'
import { type LanguageOption } from '../model/types'
import { LanguageList } from './language-list'

type LanguageComboboxProps = Omit<
  ComponentProps<typeof Button>,
  'value' | 'onChange'
> & {
  label: string
  placeholder: string
  languages: readonly LanguageOption[]
  value: readonly Language[]
  maxCount?: number
  isReadOnly?: boolean
  onChange: (value: Language[]) => void
}

const OPEN_KEYS = new Set(['ArrowDown', 'ArrowUp'])

/** One language replaces the other; with `maxCount` several can be chosen. */
export function LanguageCombobox({
  label,
  placeholder,
  languages,
  value,
  maxCount = 1,
  isReadOnly = false,
  onChange,
  ...triggerProps
}: LanguageComboboxProps) {
  const [isOpen, setIsOpen] = useState(false)
  const chosenNames = value.map((code) => getLanguageName(languages, code))

  const changeOpen = (open: boolean) => setIsOpen(open && !isReadOnly)

  const handleToggle = (code: Language) => {
    if (maxCount === 1) {
      onChange([code])
      setIsOpen(false)

      return
    }

    onChange(
      value.includes(code)
        ? value.filter((chosen) => chosen !== code)
        : [...value, code]
    )
  }

  return (
    <Popover open={isOpen && !isReadOnly} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='outline'
          role='combobox'
          aria-readonly={isReadOnly}
          className='h-auto min-h-9 w-full justify-between bg-transparent py-1.5 text-start font-normal whitespace-normal'
          onKeyDown={(event) => {
            if (!OPEN_KEYS.has(event.key)) return

            event.preventDefault()
            changeOpen(true)
          }}
          {...triggerProps}
        >
          <span className={cn(value.length === 0 && 'text-muted-foreground')}>
            {chosenNames.join(', ') || placeholder}
          </span>
          <ChevronDownIcon className='opacity-50' />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='start'
        aria-label={label}
        className='w-(--radix-popover-trigger-width) p-0'
      >
        <LanguageList
          label={label}
          languages={languages}
          value={value}
          maxCount={maxCount}
          onToggle={handleToggle}
        />
      </PopoverContent>
    </Popover>
  )
}
