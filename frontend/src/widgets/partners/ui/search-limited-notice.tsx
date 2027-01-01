import { ClockIcon } from 'lucide-react'
import { Notice } from '@/shared/ui/notice'
import { LIMITED_TITLE, getLimitedDescription } from '../model/search-status'

/** Without a role: the status line of the results already announces it. */
export function SearchLimitedNotice({ seconds }: { seconds: number }) {
  return (
    <Notice tone='warning' icon={ClockIcon} title={LIMITED_TITLE}>
      {getLimitedDescription(seconds)}
    </Notice>
  )
}
