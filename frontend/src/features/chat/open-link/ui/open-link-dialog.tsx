'use client'

import { useRestoreFocus } from '@/shared/lib'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/shared/ui/core/alert-dialog'
import { Button } from '@/shared/ui/core/button'

type OpenLinkDialogProps = {
  href: string
  /** Who sent the link; null for my own message and for a deleted account */
  senderName: string | null
  onClose: () => void
}

/** Lives outside the list of messages: scrolling can remove the message from the page. */
export function OpenLinkDialog({
  href,
  senderName,
  onClose,
}: OpenLinkDialogProps) {
  const restoreFocus = useRestoreFocus()

  return (
    <AlertDialog open onOpenChange={onClose}>
      <AlertDialogContent
        className='bg-card max-h-[90dvh] overflow-y-auto sm:max-w-120'
        {...restoreFocus}
      >
        <AlertDialogTitle className='leading-6.5'>
          Open this link?
        </AlertDialogTitle>
        <p
          dir='ltr'
          className='bg-muted min-w-0 rounded-lg p-3 text-sm wrap-anywhere'
        >
          {href}
        </p>
        <AlertDialogDescription className='wrap-anywhere'>
          It leads outside Dash Stack.
          {senderName && ` Open it only if you trust ${senderName}.`}
        </AlertDialogDescription>
        <AlertDialogFooter className='flex-row flex-wrap justify-end'>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button asChild>
            <a
              href={href}
              target='_blank'
              rel='noopener noreferrer'
              onClick={onClose}
            >
              Open link
            </a>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
