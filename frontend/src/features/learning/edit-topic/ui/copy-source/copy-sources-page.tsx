import { EmptyState } from '@/shared/ui/feedback'
import { PaginationBar } from '@/shared/ui/pagination-bar'
import { CATALOG_PAGING, pluralizeCount } from '@/entities/learning'
import type { CopySource, CopySourcesPage } from '../../model/copy-source-types'
import { CopySourceItem } from './copy-source-item'

function isSameSource(pending: CopySource | null, source: CopySource): boolean {
  if (pending?.testId !== source.testId) return false
  return (
    pending.snapshot === source.snapshot && pending.revision === source.revision
  )
}

export function CopySourcesPageView({
  result,
  page,
  onPageChange,
  disabled,
  pendingCopy,
  isCopying,
  onCopy,
}: {
  readonly result: CopySourcesPage
  readonly page: number
  readonly onPageChange: (page: number) => void
  readonly disabled: boolean
  readonly pendingCopy: CopySource | null
  readonly isCopying: boolean
  readonly onCopy: (source: CopySource) => void
}) {
  const pageCount = Math.max(
    CATALOG_PAGING.FIRST_PAGE,
    Math.ceil(result.totalCount / CATALOG_PAGING.PAGE_SIZE)
  )
  const copyDisabled = disabled || isCopying || pendingCopy !== null
  return (
    <>
      {result.items.length > 0 ? (
        <ul className='divide-y rounded-md border'>
          {result.items.map((source) => (
            <CopySourceItem
              key={`${source.testId}:${source.snapshot}`}
              source={source}
              copyDisabled={copyDisabled}
              showSpinner={isCopying && isSameSource(pendingCopy, source)}
              onCopy={onCopy}
            />
          ))}
        </ul>
      ) : (
        <EmptyState
          title='No tests on this page'
          description='Go to the previous page or change the filters.'
        />
      )}
      <p className='text-muted-foreground text-sm'>
        {pluralizeCount(result.totalCount, 'test')}
      </p>
      <PaginationBar
        ariaLabel='Test pages'
        currentPage={page}
        pageCount={pageCount}
        isPending={isCopying}
        onPageChange={onPageChange}
      />
    </>
  )
}
