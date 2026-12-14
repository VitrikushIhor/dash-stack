'use client'

import { useEffect, useRef, useState } from 'react'
import { CATALOG_PAGING, type LearningCatalogSort } from '@/entities/learning'
import {
  ALL_LEVELS,
  type CopySourceLevelFilter,
  DEFAULT_SORT,
} from './copy-source-filters'

const SEARCH_DEBOUNCE_MS = 300

// Any filter change returns to the first page; the search term is applied
// after a short pause so each keystroke does not issue a request.
export function useCopySourceFilters() {
  const [search, setSearch] = useState('')
  const [settledSearch, setSettledSearch] = useState('')
  const [level, setLevel] = useState<CopySourceLevelFilter>(ALL_LEVELS)
  const [sort, setSort] = useState<LearningCatalogSort>(DEFAULT_SORT)
  const [page, setPage] = useState<number>(CATALOG_PAGING.FIRST_PAGE)
  const previousSearch = useRef(search)

  useEffect(() => {
    if (previousSearch.current === search) return
    previousSearch.current = search
    const timeout = window.setTimeout(() => {
      setSettledSearch(search.trim())
      setPage(CATALOG_PAGING.FIRST_PAGE)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timeout)
  }, [search])

  const resettingPage =
    <T>(setValue: (value: T) => void) =>
    (value: T) => {
      setValue(value)
      setPage(CATALOG_PAGING.FIRST_PAGE)
    }

  return {
    search,
    settledSearch,
    level,
    sort,
    page,
    setPage,
    changeSearch: resettingPage(setSearch),
    changeLevel: resettingPage(setLevel),
    changeSort: resettingPage(setSort),
  }
}
