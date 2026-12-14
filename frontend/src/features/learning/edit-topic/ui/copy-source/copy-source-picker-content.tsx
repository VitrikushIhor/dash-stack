'use client'

import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/core/dialog'
import { CATALOG_PAGING, useLearningTestCopySources } from '@/entities/learning'
import { ALL_LEVELS } from '../../model/copy-source-filters'
import type { CopySource } from '../../model/copy-source-types'
import { useCopySourceFilters } from '../../model/use-copy-source-filters'
import { CopySourceFilters } from './copy-source-filters'
import { CopySourcesResults } from './copy-sources-results'
import { PendingCopyNotice } from './pending-copy-notice'

export function CopySourcePickerContent({
  actorId,
  open,
  disabled,
  pendingCopy,
  isCopying,
  onCopy,
}: {
  readonly actorId: string
  readonly open: boolean
  readonly disabled: boolean
  readonly pendingCopy: CopySource | null
  readonly isCopying: boolean
  readonly onCopy: (source?: CopySource) => void
}) {
  const filters = useCopySourceFilters()
  const query = useLearningTestCopySources(
    actorId,
    {
      search: filters.settledSearch,
      englishLevel: filters.level === ALL_LEVELS ? null : filters.level,
      sort: filters.sort,
      page: filters.page,
      pageSize: CATALOG_PAGING.PAGE_SIZE,
    },
    open
  )

  return (
    <DialogContent className='max-h-[85vh] max-w-2xl overflow-y-auto'>
      <DialogHeader>
        <DialogTitle>Add an exercise</DialogTitle>
        <DialogDescription>
          Choose one of your drafts or published tests, or reuse a public test.
          A separate copy will be added to this topic.
        </DialogDescription>
      </DialogHeader>
      <CopySourceFilters
        search={filters.search}
        level={filters.level}
        sort={filters.sort}
        onSearchChange={filters.changeSearch}
        onLevelChange={filters.changeLevel}
        onSortChange={filters.changeSort}
      />
      <CopySourcesResults
        query={query}
        page={filters.page}
        onPageChange={filters.setPage}
        disabled={disabled}
        pendingCopy={pendingCopy}
        isCopying={isCopying}
        onCopy={onCopy}
      />
      <PendingCopyNotice
        pendingCopy={pendingCopy}
        isCopying={isCopying}
        disabled={disabled}
        onRetry={() => onCopy()}
      />
    </DialogContent>
  )
}
