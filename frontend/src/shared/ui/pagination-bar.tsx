import { PaginationControls } from './pagination-controls'

export function PaginationBar({
  ariaLabel,
  currentPage,
  pageCount,
  isPending = false,
  onPageChange,
}: {
  readonly ariaLabel: string
  readonly currentPage: number
  readonly pageCount: number
  readonly isPending?: boolean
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
        isPending={isPending}
        onPreviousPage={() => onPageChange(currentPage - 1)}
        onNextPage={() => onPageChange(currentPage + 1)}
      />
    </nav>
  )
}
