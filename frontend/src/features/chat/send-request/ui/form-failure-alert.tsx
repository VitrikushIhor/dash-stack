import { ClockIcon, WifiOffIcon } from 'lucide-react'
import { Notice } from '@/shared/ui/notice'
import { type FormFailure, SEND_FAILURE } from '../model/send-failure'

/** The text stays in the field, and the button of the form sends it again. */
export function FormFailureAlert({ failure }: { failure: FormFailure }) {
  if (failure.kind === SEND_FAILURE.TRY_LATER) {
    const unit = failure.seconds === 1 ? 'second' : 'seconds'

    return (
      <Notice
        role='alert'
        tone='warning'
        icon={ClockIcon}
        title='You can’t send a request yet'
      >
        Wait {failure.seconds} {unit}, then try again. Your text is still here.
      </Notice>
    )
  }

  return (
    <Notice
      role='alert'
      tone='destructive'
      icon={WifiOffIcon}
      title='Couldn’t send your request'
    >
      Check your connection and try again. Your text is still here.
    </Notice>
  )
}
