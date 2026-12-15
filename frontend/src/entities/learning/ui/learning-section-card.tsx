import { type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/shared/lib/utils'
import { Card, CardContent, CardFooter } from '@/shared/ui/core/card'

export function LearningSectionCard({
  header,
  footer,
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof Card>, 'children'> & {
  header?: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <Card className={cn('gap-0 py-0 shadow-none', className)} {...props}>
      {header && <div className='border-b px-4 py-3'>{header}</div>}
      <CardContent className='p-4'>{children}</CardContent>
      {footer && (
        <CardFooter className='border-t px-4 py-3 [.border-t]:pt-3'>
          {footer}
        </CardFooter>
      )}
    </Card>
  )
}
