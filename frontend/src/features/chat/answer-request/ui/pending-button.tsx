'use client'

import { type ComponentProps } from 'react'
import { Loader2Icon } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'

type PendingButtonProps = Omit<ComponentProps<typeof Button>, 'onClick'> & {
  /** Another answer or this one is on its way, so nothing else can start */
  isBusy: boolean
  isPending: boolean
  onPress: () => void
}

export function PendingButton({
  isBusy,
  isPending,
  onPress,
  children,
  ...props
}: PendingButtonProps) {
  return (
    <Button
      // Not `disabled`: that would drop the focus of the keyboard.
      aria-disabled={isBusy}
      aria-busy={isPending}
      className='aria-disabled:cursor-default aria-disabled:opacity-60'
      onClick={() => {
        if (!isBusy) onPress()
      }}
      {...props}
    >
      {isPending && <Loader2Icon className='animate-spin' aria-hidden='true' />}
      {children}
    </Button>
  )
}
