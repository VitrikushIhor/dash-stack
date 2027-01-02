'use client'

import { Loader2Icon } from 'lucide-react'
import { cn, countCharacters } from '@/shared/lib'
import { Button } from '@/shared/ui/core/button'
import {
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/shared/ui/core/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/shared/ui/core/form'
import { Textarea } from '@/shared/ui/core/textarea'
import { REQUEST_LIMITS } from '@/entities/chat-request'
import type { FormFailure } from '../model/send-failure'
import { useIntroductionForm } from '../model/use-introduction-form'
import { FormFailureAlert } from './form-failure-alert'

const { minIntro, maxIntro, perDay, openDays } = REQUEST_LIMITS

type RequestFormProps = {
  displayName: string
  descriptionId: string
  draft: string
  failure: FormFailure | null
  isBusy: boolean
  onSend: (intro: string) => Promise<string | undefined>
  onLeave: (intro: string) => void
  onClose: () => void
}

export function RequestForm({
  displayName,
  descriptionId,
  draft,
  failure,
  isBusy,
  onSend,
  onLeave,
  onClose,
}: RequestFormProps) {
  const { form, onSubmit } = useIntroductionForm({
    draft,
    isBusy,
    onSend,
    onLeave,
  })

  return (
    <Form {...form}>
      <form noValidate onSubmit={onSubmit} className='grid gap-4'>
        <DialogTitle className='leading-6.5 wrap-anywhere'>
          Request to chat with {displayName}
        </DialogTitle>
        <FormField
          control={form.control}
          name='intro'
          render={({ field }) => {
            const length = countCharacters(field.value)

            return (
              <FormItem>
                <FormLabel>Introduce yourself</FormLabel>
                <FormControl>
                  <Textarea
                    className='max-h-64 min-h-32'
                    readOnly={isBusy}
                    {...field}
                  />
                </FormControl>
                <div className='text-muted-foreground flex justify-between gap-3 text-sm'>
                  <FormDescription>
                    Say what you want to practise. At least {minIntro}{' '}
                    characters.
                  </FormDescription>
                  <span
                    className={cn(
                      'tabular-nums',
                      length > maxIntro && 'text-destructive'
                    )}
                  >
                    {length}/{maxIntro}
                  </span>
                </div>
                <FormMessage role='alert' />
              </FormItem>
            )
          }}
        />
        <DialogDescription id={descriptionId}>
          You can send {perDay} requests a day. This one stays open for{' '}
          {openDays} days.
        </DialogDescription>
        {failure && <FormFailureAlert failure={failure} />}
        <DialogFooter className='flex-row flex-wrap justify-end'>
          <Button
            type='button'
            variant='outline'
            aria-disabled={isBusy}
            className='aria-disabled:cursor-default aria-disabled:opacity-60'
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type='submit'
            // Not `disabled`: that would drop the focus of the keyboard.
            aria-disabled={isBusy}
            className='aria-disabled:cursor-default aria-disabled:opacity-60'
          >
            {isBusy ? (
              <>
                <Loader2Icon className='animate-spin' aria-hidden='true' />
                Sending…
              </>
            ) : (
              'Send request'
            )}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  )
}
