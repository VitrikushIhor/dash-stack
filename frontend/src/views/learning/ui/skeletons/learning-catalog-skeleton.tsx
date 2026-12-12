import { Skeleton } from '@/shared/ui/core/skeleton'

const SKELETON_CARD_COUNT = 4

export function LearningCatalogSkeleton({
  resource,
}: {
  readonly resource: 'tests' | 'topics'
}) {
  return (
    <ul
      aria-label={`Loading ${resource}`}
      className='grid gap-4 md:grid-cols-2'
      aria-busy='true'
    >
      {Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
        <li key={index}>
          <Skeleton className='h-40 rounded-xl' />
        </li>
      ))}
    </ul>
  )
}
