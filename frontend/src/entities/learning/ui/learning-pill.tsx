import { type ComponentProps } from 'react'
import { cn } from '@/shared/lib/utils'
import { Badge } from '@/shared/ui/core/badge'

export function LearningPill({
  className,
  ...props
}: ComponentProps<typeof Badge>) {
  return (
    <Badge
      variant='outline'
      className={cn(
        'rounded-full border-transparent px-2.5 font-semibold',
        className
      )}
      {...props}
    />
  )
}
