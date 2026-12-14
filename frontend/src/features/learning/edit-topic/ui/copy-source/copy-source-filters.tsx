import { Input } from '@/shared/ui/core/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import type { LearningCatalogSort } from '@/entities/learning'
import {
  type CopySourceLevelFilter,
  LEVEL_OPTIONS,
  SORT_OPTIONS,
  isLevelFilter,
  isSort,
} from '../../model/copy-source-filters'

export function CopySourceFilters({
  search,
  level,
  sort,
  onSearchChange,
  onLevelChange,
  onSortChange,
}: {
  readonly search: string
  readonly level: CopySourceLevelFilter
  readonly sort: LearningCatalogSort
  readonly onSearchChange: (value: string) => void
  readonly onLevelChange: (value: CopySourceLevelFilter) => void
  readonly onSortChange: (value: LearningCatalogSort) => void
}) {
  return (
    <div className='grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_10rem]'>
      <label className='space-y-1 text-sm'>
        <span>Search tests</span>
        <Input
          aria-label='Search tests'
          value={search}
          onChange={(event) => onSearchChange(event.currentTarget.value)}
          placeholder='Title or description'
        />
      </label>
      <label className='space-y-1 text-sm'>
        <span>English level</span>
        <Select
          value={level}
          onValueChange={(value) => {
            if (isLevelFilter(value)) onLevelChange(value)
          }}
        >
          <SelectTrigger aria-label='Filter by English level'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LEVEL_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <label className='space-y-1 text-sm'>
        <span>Sort by</span>
        <Select
          value={sort}
          onValueChange={(value) => {
            if (isSort(value)) onSortChange(value)
          }}
        >
          <SelectTrigger aria-label='Sort tests'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
    </div>
  )
}
