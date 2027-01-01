import { UserXIcon } from 'lucide-react'
import { EmptyState } from '@/shared/ui/feedback'
import { PartnerProfileLayout } from './partner-profile-layout'

/** The same for a hidden profile and an unknown ID, because the service does not tell them apart. */
export function PartnerNotFoundPage() {
  return (
    <PartnerProfileLayout title='Partner profile'>
      <EmptyState
        icon={UserXIcon}
        title='This profile is not available'
        description='The person may have hidden it, or the link is wrong.'
        className='bg-card border-solid'
      />
    </PartnerProfileLayout>
  )
}
