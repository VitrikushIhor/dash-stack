'use client'

import { type FormEvent, useState } from 'react'
import { Button } from '@/shared/ui/core/button'
import { Input } from '@/shared/ui/core/input'
import { Label } from '@/shared/ui/core/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import {
  CATALOG_NO_LEVEL,
  CATALOG_PAGING,
  CATALOG_SORTS,
  LEARNING_ENGLISH_LEVELS,
  type LearningCatalogFilters,
} from '@/entities/learning'
import {
  ALL_LEVELS,
  CATALOG_RESOURCE,
  NO_LEVEL_LABEL,
  SORT_LABEL,
  parseEnglishLevel,
  parseSort,
} from '../model/catalog-resource'
import { type CatalogProps } from '../model/learning-catalog-query'

export function CatalogFilters({
  resource,
  filters,
  setFilters,
}: CatalogProps & { readonly filters: LearningCatalogFilters }) {
  const { singular, label } = CATALOG_RESOURCE[resource]
  const [isSearchPending, setIsSearchPending] = useState(false)

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const search = new FormData(event.currentTarget).get('search')
    if (typeof search !== 'string') return
    setIsSearchPending(true)
    void setFilters({ search, page: CATALOG_PAGING.FIRST_PAGE }).finally(() =>
      setIsSearchPending(false)
    )
  }

  function changeEnglishLevel(value: string) {
    if (value === ALL_LEVELS) {
      void setFilters({ englishLevel: null, page: CATALOG_PAGING.FIRST_PAGE })
      return
    }
    const englishLevel = parseEnglishLevel(value)
    if (englishLevel === undefined) return
    void setFilters({ englishLevel, page: CATALOG_PAGING.FIRST_PAGE })
  }

  function changeSort(value: string) {
    const sort = parseSort(value)
    if (sort === undefined) return
    void setFilters({ sort, page: CATALOG_PAGING.FIRST_PAGE })
  }

  return (
    <section aria-label={`${label} catalog filters`} className='space-y-4'>
      <form
        key={filters.search}
        className='flex flex-col gap-2 sm:flex-row'
        onSubmit={submitSearch}
      >
        <Input
          name='search'
          type='search'
          aria-label={`Search ${resource}`}
          defaultValue={filters.search}
          placeholder={`Search ${singular} titles and descriptions`}
          className='sm:max-w-xl'
        />
        <Button type='submit' disabled={isSearchPending}>
          Search
        </Button>
      </form>

      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='space-y-2'>
          <Label htmlFor={`learning-${singular}-level`}>English level</Label>
          <Select
            value={filters.englishLevel ?? ALL_LEVELS}
            onValueChange={changeEnglishLevel}
          >
            <SelectTrigger
              id={`learning-${singular}-level`}
              aria-label='English level'
              className='w-full'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_LEVELS}>All levels</SelectItem>
              <SelectItem value={CATALOG_NO_LEVEL}>{NO_LEVEL_LABEL}</SelectItem>
              {LEARNING_ENGLISH_LEVELS.map((level) => (
                <SelectItem key={level} value={level}>
                  {level}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className='space-y-2'>
          <Label htmlFor={`learning-${singular}-sort`}>Sort {resource}</Label>
          <Select value={filters.sort} onValueChange={changeSort}>
            <SelectTrigger
              id={`learning-${singular}-sort`}
              aria-label={`Sort ${resource}`}
              className='w-full'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATALOG_SORTS.map((sort) => (
                <SelectItem key={sort} value={sort}>
                  {SORT_LABEL[sort]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </section>
  )
}
