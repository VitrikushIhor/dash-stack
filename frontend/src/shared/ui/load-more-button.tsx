'use client'

import { type ComponentProps } from 'react'
import { Loader2Icon } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'

type LoadMoreButtonProps = Pick<ComponentProps<'button'>, 'ref' | 'onClick'> & {
  label: string
  isLoading: boolean
  hasFailed: boolean
}

export function LoadMoreButton({
  label,
  isLoading,
  hasFailed,
  ...props
}: LoadMoreButtonProps) {
  const idleLabel = hasFailed ? 'Try again' : label

  return (
    <Button
      variant='outline'
      // Not `disabled`: that would drop the focus of the keyboard.
      aria-disabled={isLoading}
      aria-busy={isLoading}
      className='aria-disabled:cursor-default aria-disabled:opacity-60'
      {...props}
    >
      {isLoading && <Loader2Icon className='animate-spin' aria-hidden='true' />}
      {isLoading ? 'Loading…' : idleLabel}
    </Button>
  )
}
