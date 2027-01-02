import { WifiOffIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/core/alert'
import { Button } from '@/shared/ui/core/button'

export function SaveFailedAlert({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert variant='destructive' className='bg-destructive/10 border-0'>
      <WifiOffIcon aria-hidden='true' />
      <AlertTitle>Couldn’t save your profile</AlertTitle>
      <AlertDescription className='text-foreground!'>
        Your changes are still here.
        <Button
          // As a submit button it would take Enter from the text fields.
          type='button'
          variant='outline'
          className='mt-2'
          onClick={onRetry}
        >
          Try again
        </Button>
      </AlertDescription>
    </Alert>
  )
}
