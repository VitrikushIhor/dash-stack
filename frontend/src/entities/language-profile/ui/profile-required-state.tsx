import Link from 'next/link'
import { UserIcon } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { EmptyState } from '@/shared/ui/feedback'

export function ProfileRequiredState() {
  return (
    <EmptyState
      icon={UserIcon}
      title='Tell us which languages you speak'
      description='We need your languages and level to find people for you.'
      className='bg-card border-solid'
      action={
        <Button asChild>
          <Link href={ROUTES.partnersProfile}>Fill in my profile</Link>
        </Button>
      }
    />
  )
}
