import { cn } from '@/shared/lib/utils'
import { PaginationControls } from './pagination-controls'

export const PAGINATION_BAR_ALIGN = {
  SPLIT: 'split',
  CENTER: 'center',
} as const

type PaginationBarAlign =
  (typeof PAGINATION_BAR_ALIGN)[keyof typeof PAGINATION_BAR_ALIGN]

export function PaginationBar({
  ariaLabel,
  currentPage,
  pageCount,
  isPending = false,
  align = PAGINATION_BAR_ALIGN.SPLIT,
  onPageChange,
}: {
  readonly ariaLabel: string
  readonly currentPage: number
  readonly pageCount: number
  readonly isPending?: boolean
  readonly align?: PaginationBarAlign
  readonly onPageChange: (page: number) => void
}) {
  const isCentered = align === PAGINATION_BAR_ALIGN.CENTER
  const status = (
    <p
      className={cn('text-muted-foreground text-sm', isCentered && 'px-2')}
      aria-live='polite'
      aria-current='page'
    >
      Page {currentPage} of {pageCount}
    </p>
  )

  return (
    <nav
      aria-label={ariaLabel}
      className={
        isCentered
          ? 'flex items-center justify-center'
          : 'flex items-center justify-between gap-4'
      }
    >
      {!isCentered && status}
      <PaginationControls
        canPreviousPage={currentPage > 1}
        canNextPage={currentPage < pageCount}
        isPending={isPending}
        status={isCentered ? status : undefined}
        onPreviousPage={() => onPageChange(currentPage - 1)}
        onNextPage={() => onPageChange(currentPage + 1)}
      />
    </nav>
  )
}
