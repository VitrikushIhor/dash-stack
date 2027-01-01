import { ClockIcon } from 'lucide-react'
import { LIMITED_TITLE, getLimitedDescription } from '../model/search-status'

/** Without a role: the status line of the results already announces it. */
export function SearchLimitedNotice({ seconds }: { seconds: number }) {
  return (
    <div className='bg-warning/20 flex items-start gap-3 rounded-lg px-4 py-3.5 text-sm'>
      <ClockIcon
        aria-hidden='true'
        className='text-warning-foreground mt-px size-4.5 shrink-0'
      />
      <div className='space-y-1'>
        <p className='text-warning-foreground font-semibold'>{LIMITED_TITLE}</p>
        <p>{getLimitedDescription(seconds)}</p>
      </div>
    </div>
  )
}
