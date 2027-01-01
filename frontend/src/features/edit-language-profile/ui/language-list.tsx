'use client'

import { useState } from 'react'
import { CheckIcon } from 'lucide-react'
import { type Language } from '@/shared/api/social-api'
import { cn } from '@/shared/lib/utils'
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/shared/ui/core/command'
import { type LanguageOption } from '@/entities/language-profile'
import { matchLanguage } from '../model/match-language'

type LanguageListProps = {
  label: string
  languages: readonly LanguageOption[]
  value: readonly Language[]
  maxCount: number
  onToggle: (code: Language) => void
}

/** Chosen languages come first, but only when the list opens: nothing moves under the cursor. */
function useChosenFirst({ languages, value }: LanguageListProps) {
  const [chosenAtStart] = useState(value)

  return [
    ...languages.filter(({ code }) => chosenAtStart.includes(code)),
    ...languages.filter(({ code }) => !chosenAtStart.includes(code)),
  ]
}

export function LanguageList(props: LanguageListProps) {
  const { label, value, maxCount, onToggle } = props
  const [search, setSearch] = useState('')
  const options = useChosenFirst(props)
  // With one language a new choice replaces the old one, so nothing is disabled.
  const isFull = maxCount > 1 && value.length >= maxCount

  return (
    <Command
      label={label}
      filter={(_code, query, [name = ''] = []) => matchLanguage(name, query)}
    >
      <CommandInput
        placeholder='Search languages'
        value={search}
        onValueChange={setSearch}
      />
      <p
        aria-live='polite'
        className='text-muted-foreground border-b px-3 py-2 text-sm empty:sr-only'
      >
        {isFull &&
          `You have chosen ${maxCount} languages. Remove one to add another.`}
      </p>
      <CommandList label={label} className='p-1'>
        <CommandEmpty>No languages found.</CommandEmpty>
        {options.map(({ code, name }) => {
          const isChosen = value.includes(code)

          return (
            <CommandItem
              key={code}
              value={code}
              keywords={[name]}
              disabled={isFull && !isChosen}
              aria-checked={isChosen}
              onSelect={() => {
                onToggle(code)
                setSearch('')
              }}
            >
              <CheckIcon className={cn(!isChosen && 'invisible')} />
              {name}
            </CommandItem>
          )
        })}
      </CommandList>
    </Command>
  )
}
