'use client'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'

// Radix does not allow an item with an empty value.
const EMPTY_VALUE = 'ANY'

type OptionalSelectProps<Value extends string> = {
  id: string
  emptyLabel: string
  options: readonly { value: Value; label: string }[]
  value: Value | null
  disabled?: boolean
  onChange: (value: Value | null) => void
}

/** A select whose first item means "no filter". */
export function OptionalSelect<Value extends string>({
  id,
  emptyLabel,
  options,
  value,
  disabled,
  onChange,
}: OptionalSelectProps<Value>) {
  const choose = (chosen: string) =>
    onChange(options.find((option) => option.value === chosen)?.value ?? null)

  return (
    <Select
      value={value ?? EMPTY_VALUE}
      disabled={disabled}
      onValueChange={choose}
    >
      <SelectTrigger id={id} className='w-full'>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={EMPTY_VALUE}>{emptyLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
