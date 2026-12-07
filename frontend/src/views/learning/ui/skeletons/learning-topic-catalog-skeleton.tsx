import { Skeleton } from '@/shared/ui/core/skeleton'

export function LearningTopicCatalogSkeleton({
  label = 'topics',
}: {
  label?: string
}) {
  return (
    <ul
      aria-label={`Loading ${label}`}
      className='grid gap-4 md:grid-cols-2'
      aria-busy='true'
    >
      {Array.from({ length: 4 }, (_, index) => (
        <li key={index}>
          <Skeleton className='h-40 rounded-xl' />
        </li>
      ))}
    </ul>
  )
}
