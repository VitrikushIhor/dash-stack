import { PaginationControls } from './pagination-controls'

export function PaginationBar({
  ariaLabel,
  currentPage,
  pageCount,
  onPageChange,
}: {
  readonly ariaLabel: string
  readonly currentPage: number
  readonly pageCount: number
  readonly onPageChange: (page: number) => void
}) {
  return (
    <nav
      aria-label={ariaLabel}
      className='flex items-center justify-between gap-4'
    >
      <p
        className='text-muted-foreground text-sm'
        aria-live='polite'
        aria-current='page'
      >
        Page {currentPage} of {pageCount}
      </p>
      <PaginationControls
        canPreviousPage={currentPage > 1}
        canNextPage={currentPage < pageCount}
        isPending={false}
        onPreviousPage={() => onPageChange(currentPage - 1)}
        onNextPage={() => onPageChange(currentPage + 1)}
      />
    </nav>
  )
}
